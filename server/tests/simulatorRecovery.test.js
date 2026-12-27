import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { SimulatorLease } from '../src/models/SimulatorLease.js';
import { Prediction } from '../src/models/Prediction.js';
import { OverPredictionGate } from '../src/models/OverPredictionGate.js';
import { User } from '../src/models/User.js';
import { MatchSimulator } from '../src/services/matchSimulator.js';
import { submitPrediction, processPersistedBallForPredictions } from '../src/services/predictionService.js';
import app from '../src/app.js';

const startTestServer = async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
};

const createMemoryLogger = () => {
  const logs = [];
  const warns = [];
  const errors = [];
  return {
    logs,
    warns,
    errors,
    log: (msg) => logs.push(String(msg)),
    warn: (msg) => warns.push(String(msg)),
    error: (msg) => errors.push(String(msg)),
  };
};

// Deterministic RNG that always yields legal dot/single runs (never wickets/extras)
const makeDeterministicRng = (value = 0.35) => () => value;

describe('Simulator lease loss recovery & health exposure', () => {
  const ts = Date.now();
  const matchRecovery = `rec-test-${ts}`;
  const matchCompete = `rec-compete-${ts}`;
  const matchOutage = `rec-outage-${ts}`;
  const matchPred = `rec-pred-${ts}`;
  const matchHealth = `rec-health-${ts}`;
  const allMatches = [matchRecovery, matchCompete, matchOutage, matchPred, matchHealth];
  const userEmail = `rec-user-${ts}@example.com`;
  let server;
  let baseUrl;
  let testUser;

  before(async () => {
    await connectDatabase();
    ({ server, baseUrl } = await startTestServer());
    testUser = await User.create({
      name: 'Recovery Tester',
      email: userEmail,
      password: 'Password123!',
    });
  });

  after(async () => {
    await Prediction.deleteMany({ matchId: { $in: allMatches } });
    await OverPredictionGate.deleteMany({ matchId: { $in: allMatches } });
    await Ball.deleteMany({ matchId: { $in: allMatches } });
    await SimulatorLease.deleteMany({ matchId: { $in: allMatches } });
    await Match.deleteMany({ matchId: { $in: allMatches } });
    await User.deleteOne({ email: userEmail });
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDatabase();
  });

  it('computes capped exponential recovery backoff delays deterministically', () => {
    const sim = new MatchSimulator({
      matchId: matchRecovery,
      recoveryInitialDelayMs: 1000,
      recoveryMaxDelayMs: 6000,
      logger: createMemoryLogger(),
    });

    assert.equal(sim.getRecoveryBackoffMs(1), 1000);
    assert.equal(sim.getRecoveryBackoffMs(2), 2000);
    assert.equal(sim.getRecoveryBackoffMs(3), 4000);
    assert.equal(sim.getRecoveryBackoffMs(4), 6000);
    assert.equal(sim.getRecoveryBackoffMs(10), 6000);
  });

  it('recovers from an expired lease preserving cycle, innings, over, batter/bowler state, and global seq with zero duplicates', async () => {
    await Match.create({
      matchId: matchRecovery,
      title: 'Recovery Match',
      format: 'T20',
      status: 'live',
      cycle: 2,
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'Australia', shortCode: 'AUS' },
      venue: 'Test Ground',
      startTime: new Date(),
      currentInnings: 2,
    });

    const logger = createMemoryLogger();
    const sim = new MatchSimulator({
      matchId: matchRecovery,
      intervalMs: 60000, // manual ticks for determinism
      leaseTtlMs: 2000,
      leaseRenewIntervalMs: 60000,
      autoRecover: true,
      recoveryInitialDelayMs: 60000, // trigger attemptLeaseRecovery() directly
      rng: makeDeterministicRng(0.35), // deterministic single runs
      logger,
    });

    const startRes = await sim.start();
    assert.equal(startRes.started, true);

    // Bowl 3 deliveries in cycle 2, innings 2
    for (let i = 0; i < 3; i += 1) {
      const r = await sim.tick();
      assert.equal(r.status, 'created');
    }

    const preLossState = sim.getOrCreateInningsState(2);
    const snapshot = {
      lastSeq: sim.lastSeq,
      cycle: sim.currentCycle,
      innings: sim.currentInnings,
      legalBalls: preLossState.legalBalls,
      strikerIdx: preLossState.strikerIdx,
      nonStrikerIdx: preLossState.nonStrikerIdx,
      bowlerIdx: preLossState.bowlerIdx,
      totalRuns: preLossState.totalRuns,
    };

    // Simulate laptop sleep: lease expired in MongoDB
    await SimulatorLease.updateOne(
      { matchId: matchRecovery },
      { $set: { expiresAt: new Date(Date.now() - 5000) } }
    );

    const tickOnExpired = await sim.tick();
    assert.equal(tickOnExpired.status, 'lease_lost');
    assert.equal(sim.leaseLost, true);
    assert.equal(sim.isRunning, false);
    assert.equal(sim.state, 'recovering');
    assert.ok(logger.errors.some((line) => line.includes('lease failure')));

    // Recover deterministically
    const rec = await sim.attemptLeaseRecovery();
    assert.equal(rec.recovered, true);
    assert.equal(rec.lastSeq, snapshot.lastSeq);
    assert.equal(rec.cycle, snapshot.cycle);
    assert.equal(rec.innings, snapshot.innings);
    assert.equal(sim.state, 'running');
    assert.equal(sim.leaseLost, false);
    assert.equal(sim.recoveryAttempt, 0);
    assert.ok(logger.logs.some((line) => line.includes('Lease reacquired and simulator recovered')));

    const postRecState = sim.getOrCreateInningsState(2);
    assert.equal(postRecState.legalBalls, snapshot.legalBalls);
    assert.equal(postRecState.strikerIdx, snapshot.strikerIdx);
    assert.equal(postRecState.nonStrikerIdx, snapshot.nonStrikerIdx);
    assert.equal(postRecState.bowlerIdx, snapshot.bowlerIdx);
    assert.equal(postRecState.totalRuns, snapshot.totalRuns);

    // Next delivery resumes at lastSeq + 1 with zero duplicates
    const resumedTick = await sim.tick();
    assert.equal(resumedTick.status, 'created');
    assert.equal(resumedTick.ball.seq, snapshot.lastSeq + 1);
    assert.equal(resumedTick.ball.cycle, 2);
    assert.equal(resumedTick.ball.innings, 2);

    const balls = await Ball.find({ matchId: matchRecovery }).sort({ seq: 1 }).lean();
    assert.equal(balls.length, 4);
    assert.deepEqual(balls.map((b) => b.seq), [1, 2, 3, 4]);

    await sim.stop();
  });

  it('never steals another active simulator lease, strictly renews own active lease, and recovers once rival lease expires', async () => {
    await Match.create({
      matchId: matchCompete,
      title: 'Competing Lease Match',
      format: 'T20',
      status: 'live',
      cycle: 1,
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'England', shortCode: 'ENG' },
      venue: 'Test Ground',
      startTime: new Date(),
      currentInnings: 1,
    });

    const loggerA = createMemoryLogger();
    const loggerB = createMemoryLogger();
    const simA = new MatchSimulator({
      matchId: matchCompete,
      intervalMs: 60000,
      leaseTtlMs: 3000,
      leaseRenewIntervalMs: 60000,
      autoRecover: true,
      recoveryInitialDelayMs: 60000,
      rng: makeDeterministicRng(0.1),
      logger: loggerA,
    });
    const simB = new MatchSimulator({
      matchId: matchCompete,
      intervalMs: 60000,
      leaseTtlMs: 3000,
      leaseRenewIntervalMs: 60000,
      autoRecover: false,
      rng: makeDeterministicRng(0.1),
      logger: loggerB,
    });

    assert.equal((await simA.start()).started, true);
    assert.equal((await simA.tick()).status, 'created'); // seq 1

    // Case 1: simA enters leaseLost while STILL owning an unexpired lease in MongoDB
    simA.stopDueToLeaseFailure('simulated transient network drop');
    assert.equal(simA.state, 'recovering');
    const ownRecover = await simA.attemptLeaseRecovery();
    assert.equal(ownRecover.recovered, true);
    assert.equal(simA.lastSeq, 1);

    // Case 2: Rival simB takes over the lease and writes seq 2
    await SimulatorLease.updateOne(
      { matchId: matchCompete },
      { $set: { ownerId: simB.ownerId, expiresAt: new Date(Date.now() + 15000) } }
    );
    simB.hasActiveLease = true;
    await simB.recoverState();
    assert.equal((await simB.tick()).status, 'created'); // seq 2

    // simA detects loss & MUST NOT steal simB's active lease
    simA.stopDueToLeaseFailure('stolen by rival');
    const deferred = await simA.attemptLeaseRecovery();
    assert.equal(deferred.recovered, false);
    assert.equal(deferred.retryable, true);
    assert.equal(deferred.reason, 'lease_held');
    assert.ok(loggerA.warns.some((line) => line.includes('deferred: active lease held')));

    const leaseDuringRival = await SimulatorLease.findOne({ matchId: matchCompete }).lean();
    assert.equal(leaseDuringRival.ownerId, simB.ownerId);

    // Case 3: simB's lease expires -> simA cleanly recovers and resumes from seq 3 (no duplicate seq 2!)
    await SimulatorLease.updateOne(
      { matchId: matchCompete },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );
    const takeover = await simA.attemptLeaseRecovery();
    assert.equal(takeover.recovered, true);
    assert.equal(takeover.lastSeq, 2);

    const nextTick = await simA.tick();
    assert.equal(nextTick.status, 'created');
    assert.equal(nextTick.ball.seq, 3);

    const allSeqs = (await Ball.find({ matchId: matchCompete }).sort({ seq: 1 }).lean()).map((b) => b.seq);
    assert.deepEqual(allSeqs, [1, 2, 3]);

    await simA.stop();
    await simB.stop();
  });

  it('handles transient database outage during recovery and resumes cleanly once DB returns', async () => {
    await Match.create({
      matchId: matchOutage,
      title: 'Outage Recovery Match',
      format: 'T20',
      status: 'live',
      cycle: 1,
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'New Zealand', shortCode: 'NZ' },
      venue: 'Test Ground',
      startTime: new Date(),
      currentInnings: 1,
    });

    const logger = createMemoryLogger();
    const sim = new MatchSimulator({
      matchId: matchOutage,
      intervalMs: 60000,
      leaseTtlMs: 2000,
      leaseRenewIntervalMs: 60000,
      autoRecover: true,
      recoveryInitialDelayMs: 60000,
      rng: makeDeterministicRng(0.1),
      logger,
    });

    assert.equal((await sim.start()).started, true);
    assert.equal((await sim.tick()).status, 'created'); // seq 1

    sim.stopDueToLeaseFailure('simulated DB timeout');

    // Inject transient DB error on SimulatorLease.findOne
    const originalFindOne = SimulatorLease.findOne;
    SimulatorLease.findOne = () => {
      throw new Error('MongoNetworkError: transient outage');
    };
    let failedAttempt;
    try {
      failedAttempt = await sim.attemptLeaseRecovery();
    } finally {
      SimulatorLease.findOne = originalFindOne;
    }

    assert.equal(failedAttempt.recovered, false);
    assert.equal(failedAttempt.retryable, true);
    assert.equal(failedAttempt.reason, 'db_error');
    assert.match(sim.lastError, /transient outage/);
    assert.ok(logger.errors.some((line) => line.includes('Recovery attempt #1 failed')));

    // DB returns -> next recovery attempt succeeds
    const okAttempt = await sim.attemptLeaseRecovery();
    assert.equal(okAttempt.recovered, true);
    assert.equal(sim.lastSeq, 1);
    assert.equal(sim.lastError, null);
    assert.equal(sim.recoveryAttempt, 0);

    await sim.stop();
  });

  it('preserves pending prediction across lease loss/recovery and locks/scores it on the recovered over', async () => {
    await Match.create({
      matchId: matchPred,
      title: 'Prediction Recovery Match',
      format: 'T20',
      status: 'live',
      cycle: 1,
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'South Africa', shortCode: 'RSA' },
      venue: 'Test Ground',
      startTime: new Date(),
      currentInnings: 1,
    });

    const sim = new MatchSimulator({
      matchId: matchPred,
      intervalMs: 60000,
      leaseTtlMs: 2000,
      leaseRenewIntervalMs: 60000,
      autoRecover: true,
      recoveryInitialDelayMs: 60000,
      rng: makeDeterministicRng(0.35), // single run per ball -> 6 runs per over (bucket 6-10)
      onBallPersisted: (ball) => {
        // tracked manually in test to await deterministically
        void ball;
      },
      logger: createMemoryLogger(),
    });

    assert.equal((await sim.start()).started, true);

    // Submit prediction for Over 2 (over: 1) -> bucket 6-10
    const { prediction } = await submitPrediction({
      userId: testUser._id,
      matchId: matchPred,
      payload: { innings: 1, over: 1, bucket: '6-10' },
    });
    assert.equal(prediction.status, 'pending');

    // Bowl 2 balls of Over 1, then lose lease and expire it
    for (let i = 0; i < 2; i += 1) {
      const r = await sim.tick();
      await processPersistedBallForPredictions(r.ball);
    }

    await SimulatorLease.updateOne(
      { matchId: matchPred },
      { $set: { expiresAt: new Date(Date.now() - 2000) } }
    );
    const lost = await sim.tick();
    assert.equal(lost.status, 'lease_lost');

    // Prediction must remain untouched while simulator is recovering
    const midPred = await Prediction.findById(prediction.id).lean();
    assert.equal(midPred.status, 'pending');

    // Recover and finish Over 1 (4 more balls) + Over 2 (6 balls -> 6 runs!)
    assert.equal((await sim.attemptLeaseRecovery()).recovered, true);

    for (let i = 0; i < 4; i += 1) {
      const r = await sim.tick();
      assert.equal(r.status, 'created');
      await processPersistedBallForPredictions(r.ball);
    }

    const firstOver2 = await sim.tick();
    await processPersistedBallForPredictions(firstOver2.ball);
    const lockedPred = await Prediction.findById(prediction.id).lean();
    assert.equal(lockedPred.status, 'locked');

    for (let i = 1; i < 6; i += 1) {
      const r = await sim.tick();
      assert.equal(r.status, 'created');
      await processPersistedBallForPredictions(r.ball);
    }

    const scoredPred = await Prediction.findById(prediction.id).lean();
    assert.equal(scoredPred.status, 'scored');
    assert.equal(scoredPred.actualRuns, 6);
    assert.equal(scoredPred.points, 10);

    const balls = await Ball.find({ matchId: matchPred }).sort({ seq: 1 }).lean();
    assert.equal(balls.length, 12);
    assert.deepEqual(
      balls.map((b) => b.seq),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    );

    await sim.stop();
  });

  it('keeps /api/health strict, exposes /api/health/simulator, and flags stalled live matches on /api/matches/:id', async () => {
    await Match.create({
      matchId: matchHealth,
      title: 'Health Status Match',
      format: 'T20',
      status: 'live',
      cycle: 1,
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'Sri Lanka', shortCode: 'SL' },
      venue: 'Test Ground',
      startTime: new Date(),
      currentInnings: 1,
    });

    // /api/health preserves strict Phase 1 contract { status: 'ok' }
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'ok' });

    // /api/health/simulator exposes detailed simulator status
    const simHealthRes = await fetch(`${baseUrl}/api/health/simulator`);
    assert.equal(simHealthRes.status, 200);
    const simHealthBody = await simHealthRes.json();
    assert.ok(simHealthBody.simulator);
    assert.equal(typeof simHealthBody.simulator.isStalled, 'boolean');
    assert.equal(typeof simHealthBody.simulator.isRecovering, 'boolean');

    // No lease on live match -> stalled
    const stalledRes = await fetch(`${baseUrl}/api/matches/${matchHealth}`);
    assert.equal(stalledRes.status, 200);
    const stalledBody = await stalledRes.json();
    assert.equal(stalledBody.simulator.state, 'stalled');
    assert.equal(stalledBody.simulator.isStalled, true);
    assert.equal(stalledBody.simulator.hasActiveLease, false);

    // Active unexpired lease + fresh ball -> live
    await SimulatorLease.create({
      matchId: matchHealth,
      ownerId: 'active-health-owner',
      expiresAt: new Date(Date.now() + 20000),
    });
    await Ball.create({
      matchId: matchHealth,
      cycle: 1,
      innings: 1,
      seq: 1,
      over: 0,
      ballInOver: 1,
      batter: 'A. Batter',
      bowler: 'B. Bowler',
      runs: 1,
      batterRuns: 1,
      extras: 0,
      extraType: 'none',
      isWicket: false,
      wicketType: null,
      dismissedBatter: null,
      commentary: 'Fresh delivery.',
    });

    const liveRes = await fetch(`${baseUrl}/api/matches/${matchHealth}`);
    assert.equal(liveRes.status, 200);
    const liveBody = await liveRes.json();
    assert.equal(liveBody.simulator.state, 'live');
    assert.equal(liveBody.simulator.isStalled, false);
    assert.equal(liveBody.simulator.hasActiveLease, true);
  });
});
