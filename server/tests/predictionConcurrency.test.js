import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { Prediction } from '../src/models/Prediction.js';
import {
  processPersistedBallForPredictions,
  scorePredictionsForOver,
  submitPrediction,
} from '../src/services/predictionService.js';

const createDeferred = () => {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

const makeBall = (matchId, overrides = {}) => ({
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
  commentary: 'Concurrency test ball',
  ...overrides,
});

describe('Phase 4 Step 1 Concurrency Audit Tests (Deterministic)', () => {
  const stamp = Date.now();
  const matchRace1 = `conc-r1-${stamp}`;
  const matchRace2 = `conc-r2-${stamp}`;
  const matchRace3 = `conc-r3-${stamp}`;
  const matchRace4 = `conc-r4-${stamp}`;
  const matchRace5 = `conc-r5-${stamp}`;
  const allMatchIds = [matchRace1, matchRace2, matchRace3, matchRace4, matchRace5];
  const emails = [
    `conc-u1-${stamp}@example.com`,
    `conc-u2-${stamp}@example.com`,
    `conc-u3-${stamp}@example.com`,
  ];

  let users;

  before(async () => {
    const db = await connectDatabase();
    assert.equal(db.connected, true);
    await Match.syncIndexes();
    await Ball.syncIndexes();
    await Prediction.syncIndexes();

    users = await User.create([
      { name: 'Conc User 1', email: emails[0], password: 'StrongPassword123!' },
      { name: 'Conc User 2', email: emails[1], password: 'StrongPassword123!' },
      { name: 'Conc User 3', email: emails[2], password: 'StrongPassword123!' },
    ]);

    for (const mId of allMatchIds) {
      await Match.create({
        matchId: mId,
        title: `Concurrency Match ${mId}`,
        format: 'T20',
        status: 'live',
        teamA: { name: 'India', shortCode: 'IND' },
        teamB: { name: 'Australia', shortCode: 'AUS' },
        venue: 'Test Arena',
        startTime: new Date(),
        currentInnings: 1,
        cycle: 1,
      });
    }
  });

  after(async () => {
    await Prediction.deleteMany({ matchId: { $in: allMatchIds } });
    await Ball.deleteMany({ matchId: { $in: allMatchIds } });
    await Match.deleteMany({ matchId: { $in: allMatchIds } });
    const { OverPredictionGate } = await import('../src/models/OverPredictionGate.js');
    await OverPredictionGate.deleteMany({ matchId: { $in: allMatchIds } });
    await User.deleteMany({ email: { $in: emails } });
    await disconnectDatabase();
  });

  it('1 & 5. aborts prediction when first delivery (normal ball) lands between pre-check and insert', async () => {
    const reachedInsert = createDeferred();
    const allowInsert = createDeferred();

    const submitPromise = submitPrediction({
      userId: users[0]._id,
      matchId: matchRace1,
      payload: { innings: 1, over: 0, bucket: '6-10' },
      hooks: {
        beforeGateAcquire: async () => {
          reachedInsert.resolve();
          await allowInsert.promise;
        },
      },
    });

    // Wait deterministically until pre-check passed inside the transaction
    await reachedInsert.promise;

    // First delivery of over 0 is persisted while submission is in flight
    const ball = await Ball.create(makeBall(matchRace1, { seq: 1, over: 0, ballInOver: 1, runs: 4, batterRuns: 4 }));
    await processPersistedBallForPredictions(ball);

    // Release submission -> live primary fence MUST abort the transaction with 409
    allowInsert.resolve();

    await assert.rejects(
      () => submitPromise,
      (error) => error.statusCode === 409
    );

    const count = await Prediction.countDocuments({ matchId: matchRace1 });
    assert.equal(count, 0, 'Late prediction must NEVER persist or be visible after over started');
  });

  it('5b. aborts prediction when first delivery is a WIDE landing between pre-check and insert', async () => {
    const reachedInsert = createDeferred();
    const allowInsert = createDeferred();

    const submitPromise = submitPrediction({
      userId: users[0]._id,
      matchId: matchRace5,
      payload: { innings: 1, over: 0, bucket: '0-5' },
      hooks: {
        beforeGateAcquire: async () => {
          reachedInsert.resolve();
          await allowInsert.promise;
        },
      },
    });

    await reachedInsert.promise;

    const wide = await Ball.create(
      makeBall(matchRace5, { seq: 1, over: 0, ballInOver: 1, runs: 1, batterRuns: 0, extras: 1, extraType: 'wide' })
    );
    await processPersistedBallForPredictions(wide);

    allowInsert.resolve();

    await assert.rejects(
      () => submitPromise,
      (error) => error.statusCode === 409
    );

    const count = await Prediction.countDocuments({ matchId: matchRace5 });
    assert.equal(count, 0, 'Prediction after a wide delivery must abort with 409');
  });

  it('2. allows exactly 1 prediction when the same user fires 5 simultaneous submissions', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        submitPrediction({
          userId: users[0]._id,
          matchId: matchRace2,
          payload: { innings: 1, over: 0, bucket: '6-10' },
        })
      )
    );

    const succeeded = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');

    assert.equal(succeeded.length, 1, 'Exactly 1 concurrent submission must succeed');
    assert.equal(failed.length, 4, 'All 4 duplicate concurrent submissions must fail');
    for (const f of failed) {
      assert.equal(f.reason.statusCode, 409);
    }

    const stored = await Prediction.countDocuments({ userId: users[0]._id, matchId: matchRace2 });
    assert.equal(stored, 1);
  });

  it('3. scores each prediction exactly once when 5 scoring calls race concurrently', async () => {
    await Promise.all([
      submitPrediction({ userId: users[0]._id, matchId: matchRace3, payload: { innings: 1, over: 0, bucket: '6-10' } }),
      submitPrediction({ userId: users[1]._id, matchId: matchRace3, payload: { innings: 1, over: 0, bucket: '0-5' } }),
      submitPrediction({ userId: users[2]._id, matchId: matchRace3, payload: { innings: 1, over: 0, bucket: '11+' } }),
    ]);

    // 6 legal deliveries totalling 8 runs ("6-10")
    await Ball.insertMany([
      makeBall(matchRace3, { seq: 1, over: 0, ballInOver: 1, runs: 4, batterRuns: 4 }),
      makeBall(matchRace3, { seq: 2, over: 0, ballInOver: 2, runs: 1, batterRuns: 1 }),
      makeBall(matchRace3, { seq: 3, over: 0, ballInOver: 3, runs: 1, batterRuns: 1 }),
      makeBall(matchRace3, { seq: 4, over: 0, ballInOver: 4, runs: 2, batterRuns: 2 }),
      makeBall(matchRace3, { seq: 5, over: 0, ballInOver: 5, runs: 0, batterRuns: 0 }),
      makeBall(matchRace3, { seq: 6, over: 0, ballInOver: 6, runs: 0, batterRuns: 0 }),
    ]);

    const scoreCalls = await Promise.all(
      Array.from({ length: 5 }, () =>
        scorePredictionsForOver({ matchId: matchRace3, cycle: 1, innings: 1, over: 0 })
      )
    );

    const totalModified = scoreCalls.reduce((sum, r) => sum + r.modifiedCount, 0);
    assert.equal(totalModified, 3, 'Each of the 3 predictions must be transitioned exactly once');

    const preds = await Prediction.find({ matchId: matchRace3 }).lean();
    const byUser = new Map(preds.map((p) => [p.userId.toString(), p]));
    assert.equal(byUser.get(users[0]._id.toString()).points, 10);
    assert.equal(byUser.get(users[1]._id.toString()).points, 3);
    assert.equal(byUser.get(users[2]._id.toString()).points, 3);
  });

  it('4. aborts submission and scores outgoing cycle cleanly when a cycle transition occurs mid-flight', async () => {
    // Part A: Seed a valid Cycle 1 prediction on over 0, plus a Cycle 1 partial-over ending ball
    await submitPrediction({
      userId: users[1]._id,
      matchId: matchRace4,
      payload: { innings: 1, over: 0, bucket: '0-5' },
    });

    // Pause User 0's prediction right before insert while Match transitions Cycle 1 -> Cycle 2
    const reachedInsert = createDeferred();
    const allowInsert = createDeferred();

    const staleSubmitPromise = submitPrediction({
      userId: users[0]._id,
      matchId: matchRace4,
      payload: { innings: 1, over: 0, bucket: '6-10' },
      hooks: {
        beforeGateAcquire: async () => {
          reachedInsert.resolve();
          await allowInsert.promise;
        },
      },
    });

    await reachedInsert.promise;

    // Insert Cycle 1 ball and lock its shared OverPredictionGate (matching MatchSimulator's
    // post-delivery lock contract), then roll Match directly to Cycle 2 while submission is paused.
    // Note: Match.updateOne waits for the transaction's write lock on Match to release/conflict,
    // so run it concurrently with releasing the deferred!
    const cycle1Ball = await Ball.create(
      makeBall(matchRace4, { cycle: 1, innings: 1, seq: 1, over: 0, ballInOver: 1, runs: 2, batterRuns: 2 })
    );
    await processPersistedBallForPredictions(cycle1Ball);
    const rolloverPromise = Match.updateOne(
      { matchId: matchRace4 },
      { $set: { cycle: 2, currentInnings: 1, status: 'live' } }
    );
    allowInsert.resolve();

    const [submitResult] = await Promise.allSettled([staleSubmitPromise, rolloverPromise]);
    assert.equal(submitResult.status, 'rejected', 'Submission racing with cycle rollover must fail');
    assert.equal(submitResult.reason.statusCode, 409);

    // User 0 must have ZERO predictions stored in either Cycle 1 or Cycle 2
    const u0Count = await Prediction.countDocuments({ userId: users[0]._id, matchId: matchRace4 });
    assert.equal(u0Count, 0);

    // Part B: Finish scoring Cycle 1 even though Match.cycle is ALREADY 2
    const finalCycle1Balls = [];
    for (let i = 1; i < 6; i += 1) {
      finalCycle1Balls.push(
        await Ball.create(
          makeBall(matchRace4, { cycle: 1, innings: 1, seq: 1 + i, over: 0, ballInOver: 1 + i, runs: 0, batterRuns: 0 })
        )
      );
    }
    // Add a Cycle 2 ball with 6 runs to prove Cycle 2 never bleeds into Cycle 1 scoring
    await Ball.create(
      makeBall(matchRace4, { cycle: 2, innings: 1, seq: 50, over: 0, ballInOver: 1, runs: 6, batterRuns: 6 })
    );

    await processPersistedBallForPredictions(cycle1Ball);
    await processPersistedBallForPredictions(finalCycle1Balls[finalCycle1Balls.length - 1]);

    const u1Pred = await Prediction.findOne({ userId: users[1]._id, matchId: matchRace4, cycle: 1 }).lean();
    assert.equal(u1Pred.status, 'scored');
    assert.equal(u1Pred.actualRuns, 2, 'Cycle 1 scoring must exclude Cycle 2 runs');
    assert.equal(u1Pred.points, 10);
  });
});
