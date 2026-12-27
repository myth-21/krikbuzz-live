import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { bucketForRuns, calculatePredictionPoints } from '../src/utils/predictionScoring.js';

process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const { default: app } = await import('../src/app.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { User } = await import('../src/models/User.js');
const { Match } = await import('../src/models/Match.js');
const { Ball } = await import('../src/models/Ball.js');
const { Prediction } = await import('../src/models/Prediction.js');
const {
  processPersistedBallForPredictions,
  scorePredictionsForOver,
} = await import('../src/services/predictionService.js');

const makeBallDoc = (matchId, overrides = {}) => ({
  matchId,
  cycle: 1,
  innings: 1,
  seq: 1,
  over: 0,
  ballInOver: 1,
  batter: 'Batter A',
  bowler: 'Bowler X',
  runs: 0,
  batterRuns: 0,
  extras: 0,
  extraType: 'none',
  isWicket: false,
  wicketType: null,
  dismissedBatter: null,
  commentary: 'Test delivery',
  ...overrides,
});

describe('predictionScoring unit tests', () => {
  it('maps runs to buckets and awards exact (10), adjacent (3), and miss (0) points', () => {
    assert.equal(bucketForRuns(0), '0-5');
    assert.equal(bucketForRuns(5), '0-5');
    assert.equal(bucketForRuns(6), '6-10');
    assert.equal(bucketForRuns(10), '6-10');
    assert.equal(bucketForRuns(11), '11+');
    assert.equal(bucketForRuns(24), '11+');

    // Exact matches
    assert.equal(calculatePredictionPoints('0-5', 4), 10);
    assert.equal(calculatePredictionPoints('6-10', 8), 10);
    assert.equal(calculatePredictionPoints('11+', 15), 10);

    // Adjacent matches
    assert.equal(calculatePredictionPoints('0-5', 6), 3);
    assert.equal(calculatePredictionPoints('6-10', 5), 3);
    assert.equal(calculatePredictionPoints('6-10', 11), 3);
    assert.equal(calculatePredictionPoints('11+', 10), 3);

    // Misses
    assert.equal(calculatePredictionPoints('0-5', 11), 0);
    assert.equal(calculatePredictionPoints('11+', 0), 0);
  });
});

describe('Phase 4 Step 1: Prediction Model, API, Locking, Scoring & Isolation', () => {
  const stamp = Date.now();
  const matchId = `pred-test-${stamp}`;
  const fanAEmail = `pred-fan-a-${stamp}@example.com`;
  const fanBEmail = `pred-fan-b-${stamp}@example.com`;
  const fanCEmail = `pred-fan-c-${stamp}@example.com`;
  const password = 'StrongPassword123!';

  let server;
  let baseUrl;
  let fanA;
  let fanB;
  let fanC;

  const apiReq = async (path, { token, method = 'GET', body } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, body: json };
  };

  before(async () => {
    const db = await connectDatabase();
    assert.equal(db.connected, true);
    await Match.syncIndexes();
    await Ball.syncIndexes();
    await Prediction.syncIndexes();

    server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    await Match.create({
      matchId,
      title: 'Prediction System Test Match',
      format: 'T20',
      status: 'live',
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'Australia', shortCode: 'AUS' },
      venue: 'Test Venue',
      startTime: new Date(),
      currentInnings: 1,
      cycle: 1,
    });

    const sA = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Fan A', email: fanAEmail, password },
    });
    const sB = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Fan B', email: fanBEmail, password },
    });
    const sC = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Fan C', email: fanCEmail, password },
    });
    fanA = sA.body;
    fanB = sB.body;
    fanC = sC.body;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await Prediction.deleteMany({ matchId });
    await Ball.deleteMany({ matchId });
    await Match.deleteMany({ matchId });
    await User.deleteMany({ email: { $in: [fanAEmail, fanBEmail, fanCEmail] } });
    await disconnectDatabase();
  });

  it('2. rejects unauthenticated requests to all prediction endpoints (401)', async () => {
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, { method: 'POST', body: { innings: 1, over: 0, bucket: '0-5' } })).status,
      401
    );
    assert.equal((await apiReq(`/api/matches/${matchId}/predictions/me`)).status, 401);
    assert.equal((await apiReq(`/api/matches/${matchId}/predictions/current`)).status, 401);
  });

  it('3. rejects invalid bucket, innings, and over inputs (400)', async () => {
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, {
        token: fanA.token,
        method: 'POST',
        body: { innings: 1, over: 0, bucket: '100+' },
      })).status,
      400
    );
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, {
        token: fanA.token,
        method: 'POST',
        body: { innings: 3, over: 0, bucket: '6-10' },
      })).status,
      400
    );
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, {
        token: fanA.token,
        method: 'POST',
        body: { innings: 1, over: 20, bucket: '6-10' },
      })).status,
      400
    );
  });

  it('1 & 4. accepts valid predictions (ignoring spoofed fields) and rejects duplicates (409)', async () => {
    const cur = await apiReq(`/api/matches/${matchId}/predictions/current`, { token: fanA.token });
    assert.equal(cur.status, 200);
    assert.equal(cur.body.over, 0);
    assert.equal(cur.body.isOpen, true);

    // Fan A submits with spoofed fields — server must ignore userId, cycle, points, actualRuns, status
    const resA = await apiReq(`/api/matches/${matchId}/predictions`, {
      token: fanA.token,
      method: 'POST',
      body: {
        userId: fanB.user.id,
        innings: 1,
        over: 0,
        bucket: '6-10',
        cycle: 99,
        points: 999,
        actualRuns: 50,
        status: 'scored',
      },
    });
    assert.equal(resA.status, 201);
    assert.equal(resA.body.prediction.cycle, 1);
    assert.equal(resA.body.prediction.predictedBucket, '6-10');
    assert.equal(resA.body.prediction.status, 'pending');
    assert.equal(resA.body.prediction.points, null);
    assert.equal(resA.body.prediction.actualRuns, null);

    // Verify ownership stayed with Fan A in MongoDB
    const dbPred = await Prediction.findById(resA.body.prediction.id).lean();
    assert.equal(dbPred.userId.toString(), fanA.user.id);

    // Duplicate prediction for same over must return 409
    const dup = await apiReq(`/api/matches/${matchId}/predictions`, {
      token: fanA.token,
      method: 'POST',
      body: { innings: 1, over: 0, bucket: '0-5' },
    });
    assert.equal(dup.status, 409);

    // Current opportunity now reports `submitted` for Fan A
    const afterSub = await apiReq(`/api/matches/${matchId}/predictions/current`, { token: fanA.token });
    assert.equal(afterSub.body.isOpen, false);
    assert.equal(afterSub.body.status, 'submitted');

    // Fan B predicts 0-5 and Fan C predicts 11+ for the same over 0
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, {
        token: fanB.token,
        method: 'POST',
        body: { innings: 1, over: 0, bucket: '0-5' },
      })).status,
      201
    );
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, {
        token: fanC.token,
        method: 'POST',
        body: { innings: 1, over: 0, bucket: '11+' },
      })).status,
      201
    );
  });

  it('5, 6, 7 & 10. locks on first delivery (wide), scores all three buckets including extras, and stays idempotent', async () => {
    // First delivery of over 0 is a WIDE (1 extra)
    const wide = await Ball.create(
      makeBallDoc(matchId, { seq: 1, over: 0, ballInOver: 1, runs: 1, batterRuns: 0, extras: 1, extraType: 'wide' })
    );
    await processPersistedBallForPredictions(wide);

    // Now even a new user cannot predict over 0 (409)
    const lateUser = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Late Fan', email: `late-${stamp}@example.com`, password },
    });
    const lateRes = await apiReq(`/api/matches/${matchId}/predictions`, {
      token: lateUser.body.token,
      method: 'POST',
      body: { innings: 1, over: 0, bucket: '6-10' },
    });
    assert.equal(lateRes.status, 409);
    await User.deleteOne({ email: `late-${stamp}@example.com` });

    // Current opportunity automatically advances to over 1 (open!)
    const nextOpp = await apiReq(`/api/matches/${matchId}/predictions/current`, { token: fanA.token });
    assert.equal(nextOpp.body.over, 1);
    assert.equal(nextOpp.body.isOpen, true);

    // Pending predictions for over 0 are now locked (not yet scored)
    const lockedA = await Prediction.findOne({ userId: fanA.user.id, matchId, cycle: 1, innings: 1, over: 0 }).lean();
    assert.equal(lockedA.status, 'locked');

    // Finish over 0 with 6 legal deliveries + 1 no-ball (total runs = 1w + 2nb(1+1bat) + 1b + 1lb + 0 + 1 + 2 = 8 runs => bucket "6-10")
    const rest = [
      makeBallDoc(matchId, { seq: 2, over: 0, ballInOver: 1, runs: 2, batterRuns: 1, extras: 1, extraType: 'no-ball' }),
      makeBallDoc(matchId, { seq: 3, over: 0, ballInOver: 1, runs: 1, batterRuns: 0, extras: 1, extraType: 'bye' }),
      makeBallDoc(matchId, { seq: 4, over: 0, ballInOver: 2, runs: 1, batterRuns: 0, extras: 1, extraType: 'leg-bye' }),
      makeBallDoc(matchId, { seq: 5, over: 0, ballInOver: 3, runs: 0, batterRuns: 0 }),
      makeBallDoc(matchId, { seq: 6, over: 0, ballInOver: 4, runs: 1, batterRuns: 1 }),
      makeBallDoc(matchId, { seq: 7, over: 0, ballInOver: 5, runs: 2, batterRuns: 2 }),
      // 6th legal delivery completes over 0 with total 8 runs (still "6-10")
      makeBallDoc(matchId, { seq: 8, over: 0, ballInOver: 6, runs: 0, batterRuns: 0 }),
    ];

    let lastSaved;
    for (const doc of rest) {
      lastSaved = await Ball.create(doc);
      await processPersistedBallForPredictions(lastSaved);
    }

    // Fan A (6-10) -> EXACT = 10; Fan B (0-5) -> ADJACENT = 3; Fan C (11+) -> ADJACENT = 3
    const [pA, pB, pC] = await Promise.all([
      Prediction.findOne({ userId: fanA.user.id, matchId, cycle: 1, innings: 1, over: 0 }).lean(),
      Prediction.findOne({ userId: fanB.user.id, matchId, cycle: 1, innings: 1, over: 0 }).lean(),
      Prediction.findOne({ userId: fanC.user.id, matchId, cycle: 1, innings: 1, over: 0 }).lean(),
    ]);
    assert.equal(pA.status, 'scored');
    assert.equal(pA.actualRuns, 8);
    assert.equal(pA.points, 10);
    assert.equal(pB.actualRuns, 8);
    assert.equal(pB.points, 3);
    assert.equal(pC.actualRuns, 8);
    assert.equal(pC.points, 3);

    // 10. Idempotency: re-scoring the same over must modify 0 documents and preserve points
    const rescore = await scorePredictionsForOver({ matchId, cycle: 1, innings: 1, over: 0 });
    assert.equal(rescore.scored, true);
    assert.equal(rescore.modifiedCount, 0);
    const pAAgain = await Prediction.findById(pA._id).lean();
    assert.equal(pAAgain.points, 10);
  });

  it('8. scores a partial over accurately when the innings ends early at 10 wickets', async () => {
    // Submit prediction on over 1 (still open)
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, {
        token: fanA.token,
        method: 'POST',
        body: { innings: 1, over: 1, bucket: '0-5' },
      })).status,
      201
    );
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, {
        token: fanC.token,
        method: 'POST',
        body: { innings: 1, over: 1, bucket: '11+' },
      })).status,
      201
    );

    // Insert 10 wickets ending the innings in partial over 1 (only 10 legal balls after over 0 -> 10 wickets total)
    const wicketDocs = [];
    let seq = 9;
    for (let i = 0; i < 6; i += 1) {
      wicketDocs.push(
        makeBallDoc(matchId, {
          seq: seq++,
          over: 1,
          ballInOver: i + 1,
          runs: i === 0 ? 4 : 0,
          batterRuns: i === 0 ? 4 : 0,
          isWicket: i >= 1,
          wicketType: i >= 1 ? 'bowled' : null,
          dismissedBatter: i >= 1 ? `Inn1 Batter ${i}` : null,
        })
      );
    }
    // Partial over 2 with remaining 5 wickets (only 5 legal balls!)
    assert.equal(
      (await apiReq(`/api/matches/${matchId}/predictions`, {
        token: fanB.token,
        method: 'POST',
        body: { innings: 1, over: 2, bucket: '0-5' },
      })).status,
      201
    );
    for (let i = 0; i < 5; i += 1) {
      wicketDocs.push(
        makeBallDoc(matchId, {
          seq: seq++,
          over: 2,
          ballInOver: i + 1,
          runs: i === 0 ? 1 : 0,
          batterRuns: i === 0 ? 1 : 0,
          isWicket: true,
          wicketType: 'caught',
          dismissedBatter: `Inn1 Tail ${i}`,
        })
      );
    }

    for (const doc of wicketDocs) {
      const saved = await Ball.create(doc);
      await processPersistedBallForPredictions(saved);
    }

    // Over 1 scored 4 runs => Fan A (0-5) = 10 pts, Fan C (11+) = 0 pts
    const pA1 = await Prediction.findOne({ userId: fanA.user.id, matchId, cycle: 1, innings: 1, over: 1 }).lean();
    const pC1 = await Prediction.findOne({ userId: fanC.user.id, matchId, cycle: 1, innings: 1, over: 1 }).lean();
    assert.equal(pA1.status, 'scored');
    assert.equal(pA1.actualRuns, 4);
    assert.equal(pA1.points, 10);
    assert.equal(pC1.status, 'scored');
    assert.equal(pC1.points, 0);

    // Partial over 2 (5 legal balls ended at 10 wickets, 1 run) => Fan B (0-5) = 10 pts
    const pB2 = await Prediction.findOne({ userId: fanB.user.id, matchId, cycle: 1, innings: 1, over: 2 }).lean();
    assert.equal(pB2.status, 'scored');
    assert.equal(pB2.actualRuns, 1);
    assert.equal(pB2.points, 10);
  });

  it('9 & 11. isolates cycles strictly and returns accurate prediction history', async () => {
    // Roll match to Cycle 2, Innings 1
    await Match.updateOne(
      { matchId },
      { $set: { cycle: 2, currentInnings: 1, status: 'live' } }
    );

    // Fan A can predict over 0 again in Cycle 2 without colliding with Cycle 1
    const c2Res = await apiReq(`/api/matches/${matchId}/predictions`, {
      token: fanA.token,
      method: 'POST',
      body: { innings: 1, over: 0, bucket: '11+' },
    });
    assert.equal(c2Res.status, 201);
    assert.equal(c2Res.body.prediction.cycle, 2);

    // Score Cycle 2 over 0 with 12 runs (six + six) — must NOT mix Cycle 1's 8 runs!
    for (let i = 0; i < 6; i += 1) {
      const saved = await Ball.create(
        makeBallDoc(matchId, {
          cycle: 2,
          innings: 1,
          seq: 100 + i,
          over: 0,
          ballInOver: i + 1,
          runs: i < 2 ? 6 : 0,
          batterRuns: i < 2 ? 6 : 0,
        })
      );
      await processPersistedBallForPredictions(saved);
    }

    const pC1 = await Prediction.findOne({ userId: fanA.user.id, matchId, cycle: 1, innings: 1, over: 0 }).lean();
    const pC2 = await Prediction.findOne({ userId: fanA.user.id, matchId, cycle: 2, innings: 1, over: 0 }).lean();
    assert.equal(pC1.actualRuns, 8);
    assert.equal(pC1.points, 10);
    assert.equal(pC2.actualRuns, 12);
    assert.equal(pC2.points, 10);

    // History returns all 3 Fan A predictions (Cycle 2 over 0, Cycle 1 over 1, Cycle 1 over 0) with totalPoints = 30
    const history = await apiReq(`/api/matches/${matchId}/predictions/me`, { token: fanA.token });
    assert.equal(history.status, 200);
    assert.equal(history.body.cycle, 2);
    assert.equal(history.body.totalPoints, 30);
    assert.equal(history.body.predictions.length, 3);
    assert.equal(history.body.predictions[0].cycle, 2);
  });

  it('12. keeps existing auth, health, and match APIs intact', async () => {
    assert.equal((await apiReq('/api/health')).status, 200);
    assert.equal((await apiReq('/api/auth/me', { token: fanA.token })).status, 200);
    assert.equal((await apiReq('/api/matches')).status, 200);
    assert.equal((await apiReq(`/api/matches/${matchId}`)).status, 200);
  });
});
