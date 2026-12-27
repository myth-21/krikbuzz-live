import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { SimulatorLease } from '../models/SimulatorLease.js';
import { AppError } from '../utils/AppError.js';
import { MATCH_STATUSES } from '../utils/constants.js';
import { calculateInningsScore } from '../utils/scoreCalculator.js';
import { toPublicBall } from '../utils/ballSerializer.js';

const DEFAULT_BALL_LIMIT = 200;
const MAX_BALL_LIMIT = 500;
const SIMULATOR_STALL_THRESHOLD_MS = 30000;

const buildSimulatorHealth = (match, lease, latestBall) => {
  const nowMs = Date.now();
  const leaseExpiresAt = lease?.expiresAt ? new Date(lease.expiresAt).toISOString() : null;
  const hasActiveLease = Boolean(lease?.expiresAt && new Date(lease.expiresAt).getTime() > nowMs);
  const lastDeliveryAt = latestBall?.createdAt
    ? new Date(latestBall.createdAt).toISOString()
    : null;
  const msSinceLastDelivery = lastDeliveryAt
    ? Math.max(0, nowMs - new Date(lastDeliveryAt).getTime())
    : null;

  if (match.status === MATCH_STATUSES.COMPLETED) {
    return {
      state: 'completed',
      isStalled: false,
      hasActiveLease,
      leaseExpiresAt,
      lastDeliveryAt,
      msSinceLastDelivery,
      stallThresholdMs: SIMULATOR_STALL_THRESHOLD_MS,
    };
  }

  if (match.status !== MATCH_STATUSES.LIVE) {
    return {
      state: 'idle',
      isStalled: false,
      hasActiveLease,
      leaseExpiresAt,
      lastDeliveryAt,
      msSinceLastDelivery,
      stallThresholdMs: SIMULATOR_STALL_THRESHOLD_MS,
    };
  }

  const isStalled =
    !hasActiveLease ||
    (msSinceLastDelivery !== null && msSinceLastDelivery > SIMULATOR_STALL_THRESHOLD_MS);

  return {
    state: isStalled ? 'stalled' : 'live',
    isStalled,
    hasActiveLease,
    leaseExpiresAt,
    lastDeliveryAt,
    msSinceLastDelivery,
    stallThresholdMs: SIMULATOR_STALL_THRESHOLD_MS,
  };
};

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

export const listMatches = async () => {
  const matches = await Match.find().sort({ startTime: -1 }).lean();

  return {
    matches: matches.map((match) => ({
      matchId: match.matchId,
      title: match.title,
      teamA: {
        name: match.teamA.name,
        shortCode: match.teamA.shortCode,
      },
      teamB: {
        name: match.teamB.name,
        shortCode: match.teamB.shortCode,
      },
      format: match.format,
      status: match.status,
      venue: match.venue,
      startTime: match.startTime ? match.startTime.toISOString() : null,
      currentInnings: match.currentInnings,
      cycle: match.cycle || 1,
    })),
  };
};

export const getMatchWithScoreboard = async (rawMatchId) => {
  const matchId = normalizeMatchId(rawMatchId);
  const match = await Match.findOne({ matchId });

  if (!match) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }

  const currentCycle = match.cycle || 1;
  const [inningsBalls, lease, latestBall] = await Promise.all([
    Ball.find({
      matchId,
      innings: match.currentInnings,
      ...buildCycleFilter(currentCycle),
    })
      .sort({ seq: 1 })
      .lean(),
    SimulatorLease.findOne({ matchId }).select('expiresAt ownerId').lean(),
    Ball.findOne({ matchId }).sort({ seq: -1 }).select('seq createdAt').lean(),
  ]);

  const score = calculateInningsScore(inningsBalls);

  return {
    match: match.toPublicJSON(),
    scoreboard: {
      cycle: currentCycle,
      currentInnings: match.currentInnings,
      totalRuns: score.totalRuns,
      wickets: score.wickets,
      overs: score.overs,
      legalBalls: score.legalBalls,
      runRate: score.runRate,
      extras: score.extras,
      totalDeliveries: score.totalDeliveries,
    },
    simulator: buildSimulatorHealth(match, lease, latestBall),
  };
};

export const getMatchBalls = async (rawMatchId, { since, limit } = {}) => {
  const matchId = normalizeMatchId(rawMatchId);
  const matchExists = await Match.exists({ matchId });

  if (!matchExists) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }

  let sinceSeq = null;
  if (since !== undefined && since !== '') {
    if (typeof since !== 'string' || !/^\d+$/.test(since.trim())) {
      throw new AppError('Query parameter "since" must be a non-negative integer.', 400);
    }
    sinceSeq = Number(since.trim());
    if (!Number.isSafeInteger(sinceSeq) || sinceSeq < 0) {
      throw new AppError('Query parameter "since" must be a non-negative integer.', 400);
    }
  }

  let pageLimit = DEFAULT_BALL_LIMIT;
  if (limit !== undefined && limit !== '') {
    if (typeof limit !== 'string' || !/^\d+$/.test(limit.trim())) {
      throw new AppError('Query parameter "limit" must be a positive integer.', 400);
    }
    const parsedLimit = Number(limit.trim());
    if (!Number.isSafeInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_BALL_LIMIT) {
      throw new AppError(
        `Query parameter "limit" must be an integer between 1 and ${MAX_BALL_LIMIT}.`,
        400
      );
    }
    pageLimit = parsedLimit;
  }

  const filter = { matchId };
  if (sinceSeq !== null) {
    filter.seq = { $gt: sinceSeq };
  }

  const balls = await Ball.find(filter)
    .sort({ seq: 1 })
    .limit(pageLimit)
    .lean();

  return {
    balls: balls.map(toPublicBall),
  };
};
