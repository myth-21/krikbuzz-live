import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { AppError } from '../utils/AppError.js';
import {
  MATCH_FORMATS,
  MATCH_STATUSES,
  PREDICTION_BUCKETS,
  PREDICTION_STATUSES,
} from '../utils/constants.js';
import { calculateInningsScore } from '../utils/scoreCalculator.js';
import { calculatePredictionPoints } from '../utils/predictionScoring.js';
import {
  acquireOpenOverGate,
  isGateDuplicateKeyError,
  lockOverGate,
  runWithGateTransaction,
} from './overGateService.js';

const MAX_WICKETS = 10;

const FORMAT_MAX_OVERS = Object.freeze({
  [MATCH_FORMATS.T20]: 20,
  [MATCH_FORMATS.ODI]: 50,
  [MATCH_FORMATS.TEST]: null,
});

const getMaxOvers = (format) => FORMAT_MAX_OVERS[format] ?? null;
const getMaxInnings = (format) => (format === MATCH_FORMATS.TEST ? 4 : 2);

const normalizeMatchId = (rawId) => {
  if (typeof rawId !== 'string' || !rawId.trim()) {
    throw new AppError('Match ID is required.', 400);
  }
  return rawId.trim().toLowerCase();
};

// Backward-compatible filter: legacy Ball docs without `cycle` belong to cycle 1.
const buildCycleFilter = (cycle) =>
  cycle === 1
    ? { $or: [{ cycle: 1 }, { cycle: { $exists: false } }] }
    : { cycle };

const toPredictionPublic = (doc) => ({
  id: doc._id.toString(),
  matchId: doc.matchId,
  cycle: doc.cycle,
  innings: doc.innings,
  over: doc.over,
  predictedBucket: doc.predictedBucket,
  actualRuns: doc.actualRuns,
  points: doc.points,
  status: doc.status,
  createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
  updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
});

const validatePredictionPayload = (payload = {}, format) => {
  const errors = [];
  const maxInnings = getMaxInnings(format);
  const maxOvers = getMaxOvers(format);

  const innings = payload.innings;
  if (!Number.isInteger(innings) || innings < 1 || innings > maxInnings) {
    errors.push(`Innings must be an integer between 1 and ${maxInnings}.`);
  }

  const over = payload.over;
  if (!Number.isInteger(over) || over < 0) {
    errors.push('Over must be a non-negative integer.');
  } else if (maxOvers !== null && over >= maxOvers) {
    errors.push(`Over must be less than ${maxOvers} for a ${format} match.`);
  }

  const bucket = typeof payload.bucket === 'string' ? payload.bucket.trim() : '';
  if (!PREDICTION_BUCKETS.includes(bucket)) {
    errors.push(`Bucket must be one of: ${PREDICTION_BUCKETS.join(', ')}.`);
  }

  if (errors.length > 0) {
    throw new AppError(errors.join(' '), 400);
  }

  return { innings, over, predictedBucket: bucket };
};

export const submitPrediction = async ({
  userId,
  matchId: rawMatchId,
  payload,
  hooks = null,
}) => {
  const matchId = normalizeMatchId(rawMatchId);
  let capturedCycle = null;

  try {
    const createdPrediction = await runWithGateTransaction(
      Match,
      async (session, attempt) => {
        // 1. Read match inside the transaction snapshot.
        const match = await Match.findOne({ matchId }).session(session).lean();
        if (!match) {
          throw new AppError(`Match not found: ${matchId}`, 404);
        }

        if (match.status === MATCH_STATUSES.COMPLETED) {
          throw new AppError('Predictions are closed because this match is completed.', 409);
        }

        const { innings, over, predictedBucket } = validatePredictionPayload(payload, match.format);
        const cycle = match.cycle || 1;
        const currentInnings = match.currentInnings || 1;

        // If a retry observed a cycle rollover, reject instead of silently filing into a new cycle.
        if (capturedCycle !== null && cycle !== capturedCycle) {
          throw new AppError(
            'Match cycle changed while submitting. Please refresh and try again.',
            409
          );
        }
        capturedCycle = cycle;

        if (innings < currentInnings) {
          throw new AppError('Predictions are closed for a completed innings.', 409);
        }

        const cycleFilter = buildCycleFilter(cycle);

        // 2. Write-intent guard on Match prevents concurrent cycle/innings/status rollover.
        const guardedMatch = await Match.findOneAndUpdate(
          {
            matchId,
            $or: cycle === 1 ? [{ cycle: 1 }, { cycle: { $exists: false } }] : [{ cycle }],
            status: { $ne: MATCH_STATUSES.COMPLETED },
            currentInnings: { $lte: innings },
          },
          { $set: { currentInnings } },
          {
            session,
            returnDocument: 'after',
            timestamps: false,
          }
        );

        if (!guardedMatch) {
          throw new AppError(
            'Match state changed while submitting your prediction. Please refresh and try again.',
            409
          );
        }

        // Optional deterministic test hook (runs before acquiring gate on first attempt only).
        if (hooks?.beforeGateAcquire && attempt === 1) {
          await hooks.beforeGateAcquire();
        }

        // 3. Acquire exclusive write lock on the SHARED OverPredictionGate document.
        //    Strictly serializes this submission against ball persistence for the same over!
        const gateResult = await acquireOpenOverGate({
          matchId,
          cycle,
          innings,
          over,
          session,
        });

        if (!gateResult.ok) {
          throw new AppError(
            `Predictions are locked because over ${over + 1} has already started.`,
            409
          );
        }

        // 4. Defense-in-depth check for any pre-gate/legacy Ball documents already persisted.
        const overStarted = await Ball.exists({
          matchId,
          ...cycleFilter,
          innings,
          over,
        }).session(session);

        if (overStarted) {
          throw new AppError(
            `Predictions are locked because over ${over + 1} has already started.`,
            409
          );
        }

        if (innings === currentInnings) {
          const inningsBalls = await Ball.find({ matchId, ...cycleFilter, innings })
            .sort({ seq: 1 })
            .session(session)
            .lean();
          const score = calculateInningsScore(inningsBalls);
          const maxOvers = getMaxOvers(match.format);

          if (
            score.wickets >= MAX_WICKETS ||
            (maxOvers !== null && score.completedOvers >= maxOvers)
          ) {
            throw new AppError('Predictions are closed because this innings has ended.', 409);
          }

          if (score.completedOvers > over) {
            throw new AppError(
              `Predictions are locked because over ${over + 1} has already been completed.`,
              409
            );
          }
        }

        // Optional deterministic test hook (holds the gate write lock until test releases it).
        if (hooks?.beforeInsert && attempt === 1) {
          await hooks.beforeInsert();
        }

        // 5. Insert prediction inside the same transaction holding both Match & Gate locks.
        const [prediction] = await Prediction.create(
          [
            {
              userId,
              matchId,
              cycle,
              innings,
              over,
              predictedBucket,
              actualRuns: null,
              points: null,
              status: PREDICTION_STATUSES.PENDING,
            },
          ],
          { session }
        );

        return prediction;
      }
    );

    return {
      prediction: createdPrediction.toPublicJSON(),
    };
  } catch (error) {
    if (error.code === 11000 && !isGateDuplicateKeyError(error)) {
      throw new AppError('You have already submitted a prediction for this over.', 409);
    }
    if (isGateDuplicateKeyError(error)) {
      throw new AppError('Over lock contention. Please try submitting again.', 409);
    }
    throw error;
  }
};

export const getUserPredictions = async ({ userId, matchId: rawMatchId }) => {
  const matchId = normalizeMatchId(rawMatchId);
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }

  const predictions = await Prediction.find({ userId, matchId })
    .sort({ cycle: -1, innings: -1, over: -1, createdAt: -1 })
    .lean();

  const totalPoints = predictions.reduce(
    (sum, p) => (p.status === PREDICTION_STATUSES.SCORED && typeof p.points === 'number' ? sum + p.points : sum),
    0
  );

  return {
    matchId,
    cycle: match.cycle || 1,
    totalPoints,
    predictions: predictions.map(toPredictionPublic),
  };
};

export const getCurrentPredictionOpportunity = async ({ userId, matchId: rawMatchId }) => {
  const matchId = normalizeMatchId(rawMatchId);
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }

  const cycle = match.cycle || 1;
  const innings = match.currentInnings || 1;
  const maxOvers = getMaxOvers(match.format);

  if (match.status === MATCH_STATUSES.COMPLETED) {
    return {
      matchId,
      cycle,
      innings,
      over: null,
      isOpen: false,
      status: 'locked',
      reason: 'match_completed',
      existingPrediction: null,
    };
  }

  const cycleFilter = buildCycleFilter(cycle);
  const inningsBalls = await Ball.find({ matchId, ...cycleFilter, innings })
    .sort({ seq: 1 })
    .lean();
  const score = calculateInningsScore(inningsBalls);

  if (
    score.wickets >= MAX_WICKETS ||
    (maxOvers !== null && score.completedOvers >= maxOvers)
  ) {
    return {
      matchId,
      cycle,
      innings,
      over: null,
      isOpen: false,
      status: 'locked',
      reason: 'innings_completed',
      existingPrediction: null,
    };
  }

  const activeOver = score.completedOvers;
  const activeOverStarted = inningsBalls.some((b) => b.over === activeOver);
  const targetOver = activeOverStarted ? activeOver + 1 : activeOver;

  if (maxOvers !== null && targetOver >= maxOvers) {
    return {
      matchId,
      cycle,
      innings,
      over: null,
      isOpen: false,
      status: 'locked',
      reason: 'final_over_in_progress',
      existingPrediction: null,
    };
  }

  const existing = await Prediction.findOne({
    userId,
    matchId,
    cycle,
    innings,
    over: targetOver,
  }).lean();

  return {
    matchId,
    cycle,
    innings,
    over: targetOver,
    isOpen: !existing,
    status: existing ? 'submitted' : 'open',
    reason: existing ? 'already_predicted' : null,
    existingPrediction: existing ? toPredictionPublic(existing) : null,
  };
};

/**
 * Transitions pending predictions for an over to `locked` once its first ball is persisted.
 */
export const lockPredictionsForOver = async ({ matchId, cycle, innings, over, seq = null }) => {
  try {
    await lockOverGate({ matchId, cycle, innings, over, seq });
  } catch (error) {
    // Ignore benign concurrent gate creation when already locked by the ball transaction.
    if (!isGateDuplicateKeyError(error)) {
      throw error;
    }
  }

  const result = await Prediction.updateMany(
    {
      matchId: matchId.toLowerCase(),
      cycle,
      innings,
      over,
      status: PREDICTION_STATUSES.PENDING,
    },
    {
      $set: { status: PREDICTION_STATUSES.LOCKED },
    }
  );
  return { modifiedCount: result.modifiedCount ?? 0 };
};

/**
 * Deterministically and idempotently scores all pending/locked predictions for a completed over.
 * Uses only deliveries from the matching `(matchId, cycle, innings, over)`, including all extras.
 * Atomic `updateMany` filtered by `status in ['pending', 'locked']` ensures scoring twice
 * never awards points twice.
 */
export const scorePredictionsForOver = async ({
  matchId: rawMatchId,
  cycle,
  innings,
  over,
  inningsEnded = false,
}) => {
  const matchId = normalizeMatchId(rawMatchId);
  const cycleFilter = buildCycleFilter(cycle);

  const overBalls = await Ball.find({
    matchId,
    ...cycleFilter,
    innings,
    over,
  })
    .sort({ seq: 1 })
    .lean();

  if (overBalls.length === 0) {
    return { scored: false, reason: 'no_deliveries', modifiedCount: 0, actualRuns: 0 };
  }

  const overScore = calculateInningsScore(overBalls);
  const isComplete = inningsEnded || overScore.legalBalls >= 6;

  if (!isComplete) {
    return { scored: false, reason: 'over_incomplete', modifiedCount: 0, actualRuns: overScore.totalRuns };
  }

  const actualRuns = overScore.totalRuns;
  let totalModified = 0;

  for (const bucket of PREDICTION_BUCKETS) {
    const points = calculatePredictionPoints(bucket, actualRuns);
    const updateRes = await Prediction.updateMany(
      {
        matchId,
        cycle,
        innings,
        over,
        predictedBucket: bucket,
        status: { $in: [PREDICTION_STATUSES.PENDING, PREDICTION_STATUSES.LOCKED] },
      },
      {
        $set: {
          actualRuns,
          points,
          status: PREDICTION_STATUSES.SCORED,
        },
      }
    );
    totalModified += updateRes.modifiedCount ?? 0;
  }

  return {
    scored: true,
    actualRuns,
    modifiedCount: totalModified,
  };
};

/**
 * Called right after a Ball is persisted.
 * Locks predictions for the ball's over and scores the over when it completes
 * (6 legal deliveries OR innings ends early on a partial over).
 * Computes innings completion purely from persisted deliveries of `ball.cycle`
 * so cycle rollovers can never interfere with scoring the outgoing cycle's final over.
 */
export const processPersistedBallForPredictions = async (ball) => {
  if (!ball || !ball.matchId) return { locked: 0, scored: false };

  const matchId = ball.matchId.toLowerCase();
  const cycle = ball.cycle ?? 1;
  const { innings, over } = ball;

  const lockResult = await lockPredictionsForOver({
    matchId,
    cycle,
    innings,
    over,
    seq: ball.seq,
  });

  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    return { locked: lockResult.modifiedCount, scored: false };
  }

  const cycleFilter = buildCycleFilter(cycle);
  const inningsBalls = await Ball.find({ matchId, ...cycleFilter, innings })
    .sort({ seq: 1 })
    .lean();
  const inningsScore = calculateInningsScore(inningsBalls);
  const maxOvers = getMaxOvers(match.format);

  let inningsEnded =
    inningsScore.wickets >= MAX_WICKETS ||
    (maxOvers !== null && inningsScore.completedOvers >= maxOvers);

  if (!inningsEnded && innings === 2) {
    const inn1Balls = await Ball.find({ matchId, ...cycleFilter, innings: 1 })
      .sort({ seq: 1 })
      .lean();
    if (inn1Balls.length > 0) {
      const inn1Score = calculateInningsScore(inn1Balls);
      if (inningsScore.totalRuns >= inn1Score.totalRuns + 1) {
        inningsEnded = true;
      }
    }
  }

  const scoreResult = await scorePredictionsForOver({
    matchId,
    cycle,
    innings,
    over,
    inningsEnded,
  });

  return {
    locked: lockResult.modifiedCount,
    ...scoreResult,
  };
};
