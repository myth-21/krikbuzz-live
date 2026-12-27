import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { Prediction } from '../src/models/Prediction.js';
import { OverPredictionGate } from '../src/models/OverPredictionGate.js';
import { SimulatorLease } from '../src/models/SimulatorLease.js';
import { MatchSimulator } from '../src/services/matchSimulator.js';
import { runWithGateTransaction } from '../src/services/overGateService.js';
import {
  processPersistedBallForPredictions,
  submitPrediction,
} from '../src/services/predictionService.js';

const createDeferred = () => {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

const silentLogger = { log() {}, warn() {}, error() {} };

describe('Shared OverPredictionGate Serializability & Rollback', () => {
  const stamp = Date.now();
  const matchOrdA = `gate-ord-a-${stamp}`;
  const matchOrdB = `gate-ord-b-${stamp}`;
  const matchRetry = `gate-retry-${stamp}`;
  const matchRollback = `gate-rb-${stamp}`;
  const matchCycle = `gate-cycle-${stamp}`;
  const allMatchIds = [matchOrdA, matchOrdB, matchRetry, matchRollback, matchCycle];
  const emails = [
    `gate-u1-${stamp}@example.com`,
    `gate-u2-${stamp}@example.com`,
    `gate-u3-${stamp}@example.com`,
  ];

  let users;

  before(async () => {
    const db = await connectDatabase();
    assert.equal(db.connected, true);
    await Match.syncIndexes();
    await Ball.syncIndexes();
    await Prediction.syncIndexes();
    await OverPredictionGate.syncIndexes();
    await SimulatorLease.syncIndexes();

    users = await User.create([
      { name: 'Gate User 1', email: emails[0], password: 'StrongPassword123!' },
      { name: 'Gate User 2', email: emails[1], password: 'StrongPassword123!' },
      { name: 'Gate User 3', email: emails[2], password: 'StrongPassword123!' },
    ]);

    for (const mId of allMatchIds) {
      await Match.create({
        matchId: mId,
        title: `Gate Test ${mId}`,
        format: 'T20',
        status: 'live',
        teamA: { name: 'India', shortCode: 'IND' },
        teamB: { name: 'Australia', shortCode: 'AUS' },
        venue: 'Test Stadium',
        startTime: new Date(),
        currentInnings: 1,
        cycle: 1,
      });
    }
  });

  after(async () => {
    await Prediction.deleteMany({ matchId: { $in: allMatchIds } });
    await OverPredictionGate.deleteMany({ matchId: { $in: allMatchIds } });
    await Ball.deleteMany({ matchId: { $in: allMatchIds } });
    await Match.deleteMany({ matchId: { $in: allMatchIds } });
    await SimulatorLease.deleteMany({ matchId: { $in: allMatchIds } });
    await User.deleteMany({ email: { $in: emails } });
    await disconnectDatabase();
  });

  it('Ordering A: prediction acquires gate FIRST -> commits BEFORE Ball 1 -> ball locks gate and prediction is locked/scored', async () => {
    const gateAcquired = createDeferred();
    const releasePrediction = createDeferred();
    const events = [];

    const sim = new MatchSimulator({
      matchId: matchOrdA,
      useLease: true,
      rng: () => 0.70, // FOUR
      logger: silentLogger,
    });
    assert.equal(await sim.acquireLease(), true);

    const predPromise = submitPrediction({
      userId: users[0]._id,
      matchId: matchOrdA,
      payload: { innings: 1, over: 0, bucket: '0-5' },
      hooks: {
        beforeInsert: async () => {
          gateAcquired.resolve();
          await releasePrediction.promise;
        },
      },
    }).then((res) => {
      events.push('prediction_committed');
      return res;
    });

    await gateAcquired.promise;

    // Launch simulator Ball 1 while prediction holds the exclusive OverPredictionGate write lock!
    const ballPromise = sim.tick().then((res) => {
      events.push('ball_committed');
      return res;
    });

    // Release prediction so it commits FIRST, allowing the serialized ball tx to proceed SECOND.
    releasePrediction.resolve();

    const [predRes, ballRes] = await Promise.all([predPromise, ballPromise]);
    assert.equal(predRes.prediction.status, 'pending');
    assert.equal(ballRes.status, 'created');
    assert.equal(ballRes.ball.seq, 1);
    assert.deepEqual(events, ['prediction_committed', 'ball_committed']);

    const gate = await OverPredictionGate.findOne({ matchId: matchOrdA, cycle: 1, innings: 1, over: 0 }).lean();
    assert.equal(gate.locked, true);
    assert.equal(gate.lockedAtSeq, 1);

    await processPersistedBallForPredictions(ballRes.ball);
    const predAfterBall = await Prediction.findById(predRes.prediction.id).lean();
    assert.equal(predAfterBall.status, 'locked');

    await sim.stop();
  });

  it('Ordering B: simulator commits Ball 1 FIRST (locks gate) -> concurrent prediction is rejected with 409', async () => {
    const beforeGate = createDeferred();
    const resumeSubmit = createDeferred();

    const sim = new MatchSimulator({
      matchId: matchOrdB,
      useLease: true,
      rng: () => 0.84, // WIDE (illegal delivery still locks the over!)
      logger: silentLogger,
    });
    assert.equal(await sim.acquireLease(), true);

    const predPromise = submitPrediction({
      userId: users[0]._id,
      matchId: matchOrdB,
      payload: { innings: 1, over: 0, bucket: '0-5' },
      hooks: {
        beforeGateAcquire: async () => {
          beforeGate.resolve();
          await resumeSubmit.promise;
        },
      },
    });

    await beforeGate.promise;

    // Ball 1 commits FIRST and locks the shared OverPredictionGate atomically.
    const ballRes = await sim.tick();
    assert.equal(ballRes.status, 'created');
    assert.equal(ballRes.ball.extraType, 'wide');

    const gate = await OverPredictionGate.findOne({ matchId: matchOrdB, cycle: 1, innings: 1, over: 0 }).lean();
    assert.equal(gate.locked, true);
    assert.equal(gate.lockedAtSeq, 1);

    // Resuming prediction MUST fail strictly with 409 and store 0 predictions.
    resumeSubmit.resolve();
    await assert.rejects(
      () => predPromise,
      (error) => error.statusCode === 409
    );
    assert.equal(await Prediction.countDocuments({ matchId: matchOrdB }), 0);

    await sim.stop();
  });

  it('retries cleanly on OverPredictionGate upsert contention when 3 different users submit simultaneously', async () => {
    const results = await Promise.all(
      users.map((u) =>
        submitPrediction({
          userId: u._id,
          matchId: matchRetry,
          payload: { innings: 1, over: 0, bucket: '6-10' },
        })
      )
    );

    assert.equal(results.length, 3);
    assert.equal(await Prediction.countDocuments({ matchId: matchRetry }), 3);

    const gate = await OverPredictionGate.findOne({ matchId: matchRetry, cycle: 1, innings: 1, over: 0 }).lean();
    assert.equal(gate.locked, false);
    assert.equal(gate.revision, 3);
  });

  it('rolls back BOTH Ball insert and OverPredictionGate lock when transaction aborts', async () => {
    await assert.rejects(
      () =>
        runWithGateTransaction(Ball, async (session) => {
          await Ball.create(
            [
              {
                matchId: matchRollback,
                cycle: 1,
                innings: 1,
                seq: 1,
                over: 0,
                ballInOver: 1,
                batter: 'Batter A',
                bowler: 'Bowler X',
                runs: 6,
                batterRuns: 6,
                extras: 0,
                extraType: 'none',
                isWicket: false,
                wicketType: null,
                dismissedBatter: null,
                commentary: 'Should roll back completely',
              },
            ],
            { session }
          );
          await OverPredictionGate.create(
            [{ matchId: matchRollback, cycle: 1, innings: 1, over: 0, locked: true, lockedAtSeq: 1, revision: 1 }],
            { session }
          );
          throw new Error('simulated failure before commit');
        }),
      /simulated failure before commit/
    );

    assert.equal(await Ball.countDocuments({ matchId: matchRollback }), 0);
    assert.equal(await OverPredictionGate.countDocuments({ matchId: matchRollback }), 0);
  });

  it('preserves independent cycle gates, global seq continuity, and lease ownership across cycle rollovers', async () => {
    const sim = new MatchSimulator({
      matchId: matchCycle,
      useLease: true,
      loopForever: true,
      rng: () => 0.97, // wicket
      logger: silentLogger,
    });
    assert.equal(await sim.acquireLease(), true);

    // Cycle 1: 20 wickets (seq 1..20)
    for (let i = 0; i < 20; i += 1) {
      await sim.tick();
    }

    // Cycle 1 over 0 gate is locked at seq 1
    const c1Gate = await OverPredictionGate.findOne({ matchId: matchCycle, cycle: 1, innings: 1, over: 0 }).lean();
    assert.equal(c1Gate.locked, true);
    assert.equal(c1Gate.lockedAtSeq, 1);

    // Cycle 2 over 0 gate is NOT yet locked -> prediction succeeds cleanly!
    const c2Pred = await submitPrediction({
      userId: users[0]._id,
      matchId: matchCycle,
      payload: { innings: 1, over: 0, bucket: '0-5' },
    });
    assert.equal(c2Pred.prediction.cycle, 2);

    // Cycle 2 ball 1 (seq 21) locks Cycle 2's gate without affecting Cycle 1's gate
    const c2Ball = await sim.tick();
    assert.equal(c2Ball.ball.cycle, 2);
    assert.equal(c2Ball.ball.seq, 21);

    const c2Gate = await OverPredictionGate.findOne({ matchId: matchCycle, cycle: 2, innings: 1, over: 0 }).lean();
    assert.equal(c2Gate.locked, true);
    assert.equal(c2Gate.lockedAtSeq, 21);

    const lease = await SimulatorLease.findOne({ matchId: matchCycle }).lean();
    assert.equal(lease.ownerId, sim.ownerId);

    await sim.stop();
  });
});
