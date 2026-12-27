import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { SimulatorLease } from '../src/models/SimulatorLease.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { ensureDemoMatch } from '../src/services/matchInitService.js';
import { MatchSimulator } from '../src/services/matchSimulator.js';
import { calculateInningsScore } from '../src/utils/scoreCalculator.js';

/**
 * Creates a deterministic RNG returning values from a sequence, looping the last value.
 * DELIVERY_WEIGHTS total = 100:
 * dot: 0..28, single: 28..54, two: 54..64, three: 64..66, four: 66..77, six: 77..82,
 * wide: 82..87, no-ball: 87..90, bye: 90..92, leg-bye: 92..95, wicket: 95..100
 */
const makeSeqRng = (values) => {
  let i = 0;
  return () => {
    const val = values[Math.min(i, values.length - 1)];
    i += 1;
    return val;
  };
};

describe('Phase 3 Step 2: Demo Init, Simulator & Match APIs', () => {
  const stamp = Date.now();
  const simMatchId = `sim-test-${stamp}`;
  const allOutMatchId = `allout-test-${stamp}`;
  const leaseMatchId = `lease-test-${stamp}`;

  let server;
  let baseUrl;

  before(async () => {
    const db = await connectDatabase();
    assert.equal(db.connected, true);
    await Match.syncIndexes();
    await Ball.syncIndexes();
    await SimulatorLease.syncIndexes();

    server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    const ids = [simMatchId, allOutMatchId, leaseMatchId];
    await Ball.deleteMany({ matchId: { $in: ids } });
    await Match.deleteMany({ matchId: { $in: ids } });
    await SimulatorLease.deleteMany({ matchId: { $in: ids } });
    await disconnectDatabase();
  });

  it('creates demo match idempotently without duplicates on repeated startup calls', async () => {
    const first = await ensureDemoMatch();
    const second = await ensureDemoMatch();

    assert.equal(first.match.matchId, 'demo');
    assert.equal(second.match.matchId, 'demo');
    assert.equal(second.created, false);

    const demoCount = await Match.countDocuments({ matchId: 'demo' });
    assert.equal(demoCount, 1);
  });

  it('persists mixed deliveries, enforces cricket rules, completes over, and handles restart recovery', async () => {
    await Match.create({
      matchId: simMatchId,
      title: 'Isolated Simulator Test T20',
      format: 'T20',
      status: 'live',
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'Australia', shortCode: 'AUS' },
      venue: 'Test Ground',
      startTime: new Date(),
      currentInnings: 1,
    });

    // Delivery picks:
    // 1. dot (0.10)      -> legal 1 (0.1), runs 0
    // 2. wide (0.84)     -> illegal, legal still 1, runs 1
    // 3. no-ball (0.88), batPick 0.2 -> no-ball + 0 bat, illegal, legal still 1, runs 2
    // 4. bye (0.91), byePick 0.1     -> bye 1, legal 2, runs 3
    // 5. leg-bye (0.93), lbPick 0.1  -> leg-bye 1, legal 3, runs 4
    // 6. four (0.70)                 -> legal 4, runs 8
    // 7. wicket (0.97), caught(0.1)  -> legal 5, wicket 1, runs 8
    // 8. single (0.30)               -> legal 6 (completes over 0 -> over 1!), runs 9
    // 9. dot (0.10) after restart recovery -> over 1, ballInOver 1, seq 9
    const rng = makeSeqRng([
      0.10, 0.20,          // dot
      0.84,                // wide
      0.88, 0.20,          // no-ball (0 bat)
      0.91, 0.10,          // bye (1)
      0.93, 0.10,          // leg-bye (1)
      0.70,                // four
      0.97, 0.10,          // wicket (caught)
      0.30,                // single (6th legal ball completes over)
    ]);

    const sim1 = new MatchSimulator({
      matchId: simMatchId,
      useLease: false,
      rng,
      logger: { log() {}, warn() {}, error() {} },
    });

    for (let i = 0; i < 8; i += 1) {
      const res = await sim1.tick();
      assert.equal(res.status, 'created');
    }

    const ballsAfterOver = await Ball.find({ matchId: simMatchId }).sort({ seq: 1 }).lean();
    assert.equal(ballsAfterOver.length, 8);
    assert.deepEqual(
      ballsAfterOver.map((b) => b.seq),
      [1, 2, 3, 4, 5, 6, 7, 8]
    );

    // Check illegal deliveries did not increment over/ball count
    assert.equal(ballsAfterOver[1].extraType, 'wide');
    assert.equal(ballsAfterOver[2].extraType, 'no-ball');
    assert.equal(ballsAfterOver[3].extraType, 'bye');
    assert.equal(ballsAfterOver[4].extraType, 'leg-bye');
    assert.equal(ballsAfterOver[6].isWicket, true);
    assert.ok(ballsAfterOver[6].dismissedBatter);

    // Verify scoreboard calculation matches stored deliveries exactly
    const score = calculateInningsScore(ballsAfterOver);
    assert.equal(score.totalRuns, 9);
    assert.equal(score.wickets, 1);
    assert.equal(score.legalBalls, 6);
    assert.equal(score.overs, '1.0');
    assert.equal(score.extras.wide, 1);
    assert.equal(score.extras.noBall, 1);
    assert.equal(score.extras.bye, 1);
    assert.equal(score.extras.legBye, 1);

    // Simulate restart recovery with a brand new MatchSimulator instance
    const sim2 = new MatchSimulator({
      matchId: simMatchId,
      useLease: false,
      rng: makeSeqRng([0.10, 0.20]),
      logger: { log() {}, warn() {}, error() {} },
    });

    const recoveredTick = await sim2.tick();
    assert.equal(recoveredTick.status, 'created');
    assert.equal(recoveredTick.ball.seq, 9);
    assert.equal(recoveredTick.ball.over, 1);
    assert.equal(recoveredTick.ball.ballInOver, 1);
  });

  it('ends innings strictly at 10 wickets and marks match completed after innings 2', async () => {
    await Match.create({
      matchId: allOutMatchId,
      title: 'All-Out Integrity Test',
      format: 'T20',
      status: 'live',
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'Australia', shortCode: 'AUS' },
      venue: 'Test Oval',
      startTime: new Date(),
      currentInnings: 1,
    });

    // Always pick wicket (0.97) with caught (0.10)
    const wicketRng = () => 0.97;
    const sim = new MatchSimulator({
      matchId: allOutMatchId,
      useLease: false,
      rng: makeSeqRng(Array(60).fill(0.97)),
      logger: { log() {}, warn() {}, error() {} },
    });
    // Ensure pickWeighted for wicketType doesn't crash on 0.97
    sim.rng = wicketRng;

    for (let i = 0; i < 10; i += 1) {
      const r = await sim.tick();
      assert.equal(r.status, 'created');
      assert.equal(r.ball.innings, 1);
    }

    const inn1Balls = await Ball.find({ matchId: allOutMatchId, innings: 1 }).lean();
    assert.equal(calculateInningsScore(inn1Balls).wickets, 10);

    let updatedMatch = await Match.findOne({ matchId: allOutMatchId }).lean();
    assert.equal(updatedMatch.currentInnings, 2);
    assert.equal(updatedMatch.status, 'live');

    for (let i = 0; i < 10; i += 1) {
      const r = await sim.tick();
      assert.equal(r.status, 'created');
      assert.equal(r.ball.innings, 2);
    }

    const inn2Balls = await Ball.find({ matchId: allOutMatchId, innings: 2 }).lean();
    assert.equal(calculateInningsScore(inn2Balls).wickets, 10);

    updatedMatch = await Match.findOne({ matchId: allOutMatchId }).lean();
    assert.equal(updatedMatch.status, 'completed');

    // Further ticks must NOT generate additional balls once completed
    const afterComplete = await sim.tick();
    assert.equal(afterComplete.status, 'completed');
    const totalBalls = await Ball.countDocuments({ matchId: allOutMatchId });
    assert.equal(totalBalls, 20);
  });

  it('enforces strict lease acquisition, periodic renewal, ownership protection, and immediate stop on renewal failure', async () => {
    await Match.create({
      matchId: leaseMatchId,
      title: 'Lease Lock Test',
      format: 'T20',
      status: 'live',
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'Australia', shortCode: 'AUS' },
      venue: 'Test Arena',
      startTime: new Date(),
      currentInnings: 1,
    });

    const silentLogger = { log() {}, warn() {}, error() {} };
    const simA = new MatchSimulator({
      matchId: leaseMatchId,
      intervalMs: 400,
      leaseTtlMs: 2000,
      leaseRenewIntervalMs: 150,
      useLease: true,
      logger: silentLogger,
    });
    const simB = new MatchSimulator({
      matchId: leaseMatchId,
      intervalMs: 400,
      leaseTtlMs: 2000,
      leaseRenewIntervalMs: 150,
      useLease: true,
      logger: silentLogger,
    });

    // 1. Concurrent start(): exactly one instance acquires the lease and runs
    const [startA, startB] = await Promise.all([simA.start(), simB.start()]);
    const winners = [startA, startB].filter((r) => r.started);
    const losers = [startA, startB].filter((r) => !r.started);
    assert.equal(winners.length, 1, 'Exactly one simulator instance should start');
    assert.equal(losers.length, 1, 'Second simulator instance must be blocked');
    assert.equal(losers[0].reason, 'lease_held');

    const owner = startA.started ? simA : simB;
    const standby = startA.started ? simB : simA;

    // 2. Standby cannot release owner's lease
    const releaseAttempt = await standby.releaseLease();
    assert.equal(releaseAttempt.deletedCount, 0);
    const leaseAfterStandbyRelease = await SimulatorLease.findOne({ matchId: leaseMatchId }).lean();
    assert.equal(leaseAfterStandbyRelease.ownerId, owner.ownerId);

    // 3. Periodic renewal actively extends expiresAt while owner runs
    const initialExpiry = new Date(leaseAfterStandbyRelease.expiresAt).getTime();
    await new Promise((resolve) => setTimeout(resolve, 450));
    const renewedLease = await SimulatorLease.findOne({ matchId: leaseMatchId }).lean();
    assert.equal(renewedLease.ownerId, owner.ownerId);
    assert.ok(
      new Date(renewedLease.expiresAt).getTime() > initialExpiry,
      'Periodic renewal must extend expiresAt'
    );

    // 4. Simulate lease loss (stolen by another owner): owner MUST stop immediately
    await SimulatorLease.updateOne(
      { matchId: leaseMatchId },
      { $set: { ownerId: 'other-process-owner', expiresAt: new Date(Date.now() + 30000) } }
    );
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (owner.inFlightTick) {
      await owner.inFlightTick.catch(() => {});
    }
    assert.equal(owner.isRunning, false, 'Owner must stop running immediately after losing lease');
    assert.equal(owner.leaseLost, true, 'Owner must flag leaseLost=true');
    assert.equal(owner.timer, null, 'Owner tick timer must be cleared');
    assert.equal(owner.renewalTimer, null, 'Owner renewal timer must be cleared');

    const countAtLoss = await Ball.countDocuments({ matchId: leaseMatchId });
    const tickAfterLoss = await owner.tick();
    assert.equal(tickAfterLoss.status, 'lease_lost');
    const countAfterLoss = await Ball.countDocuments({ matchId: leaseMatchId });
    assert.equal(countAfterLoss, countAtLoss, 'Stopped owner must not write any more deliveries');

    // Clean up fake owner row directly & verify standby can now acquire cleanly
    await SimulatorLease.deleteOne({ matchId: leaseMatchId, ownerId: 'other-process-owner' });
    assert.equal(await standby.acquireLease(), true);
    assert.equal(await owner.acquireLease(), false);
    await standby.stop();

    // 5. Verify renewal strictly refuses to reclaim an expired lease (no upsert)
    const expiredSim = new MatchSimulator({
      matchId: leaseMatchId,
      leaseTtlMs: 1000,
      useLease: true,
      logger: silentLogger,
    });
    assert.equal(await expiredSim.renewLease(), false);
    assert.equal(await SimulatorLease.findOne({ matchId: leaseMatchId }), null);

    // 6. Verify renewal DB error stops simulator immediately
    const errSim = new MatchSimulator({
      matchId: leaseMatchId,
      intervalMs: 400,
      leaseTtlMs: 2000,
      leaseRenewIntervalMs: 150,
      useLease: true,
      logger: silentLogger,
    });
    assert.equal((await errSim.start()).started, true);
    const originalRenew = errSim.renewLease.bind(errSim);
    errSim.renewLease = async () => {
      throw new Error('simulated MongoDB outage');
    };
    const errTick = await errSim.tick();
    assert.equal(errTick.status, 'lease_lost');
    assert.equal(errSim.isRunning, false);
    assert.equal(errSim.leaseLost, true);
    errSim.renewLease = originalRenew;
    await errSim.releaseLease();
  });

  it('serves GET /api/matches, GET /api/matches/:id, and GET /api/matches/:id/balls?since=<seq>', async () => {
    const listRes = await fetch(`${baseUrl}/api/matches`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.ok(Array.isArray(listBody.matches));
    assert.ok(listBody.matches.some((m) => m.matchId === simMatchId));
    assert.ok(listBody.matches.some((m) => m.matchId === 'demo'));

    const detailRes = await fetch(`${baseUrl}/api/matches/${simMatchId}`);
    assert.equal(detailRes.status, 200);
    const detailBody = await detailRes.json();
    assert.equal(detailBody.match.matchId, simMatchId);
    assert.equal(detailBody.scoreboard.totalRuns, 9);
    assert.equal(detailBody.scoreboard.wickets, 1);
    assert.equal(detailBody.scoreboard.legalBalls, 7);
    assert.equal(detailBody.scoreboard.overs, '1.1');

    const allBallsRes = await fetch(`${baseUrl}/api/matches/${simMatchId}/balls`);
    assert.equal(allBallsRes.status, 200);
    const allBallsBody = await allBallsRes.json();
    assert.deepEqual(
      allBallsBody.balls.map((b) => b.seq),
      [1, 2, 3, 4, 5, 6, 7, 8, 9]
    );

    const sinceRes = await fetch(`${baseUrl}/api/matches/${simMatchId}/balls?since=6`);
    assert.equal(sinceRes.status, 200);
    const sinceBody = await sinceRes.json();
    assert.deepEqual(
      sinceBody.balls.map((b) => b.seq),
      [7, 8, 9]
    );

    const emptySinceRes = await fetch(`${baseUrl}/api/matches/${simMatchId}/balls?since=9`);
    assert.equal(emptySinceRes.status, 200);
    assert.deepEqual(await emptySinceRes.json(), { balls: [] });

    const limitRes = await fetch(`${baseUrl}/api/matches/${simMatchId}/balls?since=0&limit=3`);
    assert.equal(limitRes.status, 200);
    assert.deepEqual(
      (await limitRes.json()).balls.map((b) => b.seq),
      [1, 2, 3]
    );

    const invalidSinceRes = await fetch(`${baseUrl}/api/matches/${simMatchId}/balls?since=-1`);
    assert.equal(invalidSinceRes.status, 400);

    const notFoundRes = await fetch(`${baseUrl}/api/matches/does-not-exist`);
    assert.equal(notFoundRes.status, 404);
  });

  it('keeps /api/health and auth middleware intact', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'ok' });

    const meRes = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(meRes.status, 401);
  });
});
