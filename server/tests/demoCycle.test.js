import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import app from '../src/app.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { SimulatorLease } from '../src/models/SimulatorLease.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { MatchSimulator } from '../src/services/matchSimulator.js';
import { MatchWebSocketHub } from '../src/services/wsHub.js';

const silentLogger = { log() {}, warn() {}, error() {} };

const waitForOpen = (ws) =>
  new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });

const collectMessages = (ws, count) =>
  new Promise((resolve, reject) => {
    const out = [];
    const onMessage = (raw) => {
      out.push(JSON.parse(raw.toString()));
      if (out.length >= count) {
        cleanup();
        resolve(out);
      }
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      ws.removeListener('message', onMessage);
      ws.removeListener('error', onError);
    };
    ws.on('message', onMessage);
    ws.on('error', onError);
  });

describe('Continuous demo match cycling & sequence continuity', () => {
  const stamp = Date.now();
  const loopMatchId = `loop-test-${stamp}`;
  const legacyMatchId = `legacy-test-${stamp}`;

  let server;
  let hub;
  let httpBase;
  let wsBase;

  before(async () => {
    const db = await connectDatabase();
    assert.equal(db.connected, true);
    await Match.syncIndexes();
    await Ball.syncIndexes();
    await SimulatorLease.syncIndexes();

    server = http.createServer(app);
    hub = new MatchWebSocketHub({ logger: silentLogger, heartbeatIntervalMs: 60000 });
    hub.attach(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    httpBase = `http://127.0.0.1:${port}`;
    wsBase = `ws://127.0.0.1:${port}`;
  });

  after(async () => {
    await hub.close();
    await new Promise((resolve) => server.close(resolve));
    const ids = [loopMatchId, legacyMatchId];
    await Ball.deleteMany({ matchId: { $in: ids } });
    await Match.deleteMany({ matchId: { $in: ids } });
    await SimulatorLease.deleteMany({ matchId: { $in: ids } });
    await disconnectDatabase();
  });

  it('loops across 2+ full cycles with continuous global seq, preserved history, cycle-scoped scoreboard, and live WS continuity', async () => {
    await Match.create({
      matchId: loopMatchId,
      title: 'Looping Demo Cycle Test',
      format: 'T20',
      status: 'live',
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'Australia', shortCode: 'AUS' },
      venue: 'Test Stadium',
      startTime: new Date(),
      currentInnings: 1,
      cycle: 1,
    });

    // Deterministic RNG that always bowls a wicket (0.97) except when switched to a four (0.70)
    let forceFour = false;
    const sim = new MatchSimulator({
      matchId: loopMatchId,
      useLease: true,
      loopForever: true,
      onBallPersisted: (ball) => hub.publishBall(ball),
      rng: () => (forceFour ? 0.70 : 0.97),
      logger: silentLogger,
    });

    assert.equal(await sim.acquireLease(), true);

    // Connect a live WebSocket client before Cycle 1 starts
    const liveWs = new WebSocket(`${wsBase}/ws?matchId=${loopMatchId}&since=0`);
    const allLivePromise = collectMessages(liveWs, 41);
    await waitForOpen(liveWs);

    // Cycle 1: 10 wickets in innings 1 + 10 wickets in innings 2 => seq 1..20
    for (let i = 0; i < 20; i += 1) {
      const res = await sim.tick();
      assert.equal(res.status, 'created');
      assert.equal(res.ball.cycle, 1);
      assert.equal(res.ball.seq, i + 1);
    }

    // Immediately after Cycle 1 ends, match must stay LIVE and roll to Cycle 2, Innings 1!
    let matchDoc = await Match.findOne({ matchId: loopMatchId }).lean();
    assert.equal(matchDoc.status, 'live');
    assert.equal(matchDoc.cycle, 2);
    assert.equal(matchDoc.currentInnings, 1);

    // Scoreboard for Cycle 2 Innings 1 MUST be 0/0 (0.0) — NOT carrying Cycle 1 wickets!
    let detailRes = await (await fetch(`${httpBase}/api/matches/${loopMatchId}`)).json();
    assert.equal(detailRes.scoreboard.cycle, 2);
    assert.equal(detailRes.scoreboard.currentInnings, 1);
    assert.equal(detailRes.scoreboard.totalRuns, 0);
    assert.equal(detailRes.scoreboard.wickets, 0);
    assert.equal(detailRes.scoreboard.legalBalls, 0);
    assert.equal(detailRes.scoreboard.overs, '0.0');

    // Cycle 2: 20 more wickets => seq 21..40, rolls to Cycle 3, Innings 1!
    for (let i = 0; i < 20; i += 1) {
      const res = await sim.tick();
      assert.equal(res.status, 'created');
      assert.equal(res.ball.cycle, 2);
      assert.equal(res.ball.seq, 21 + i);
    }

    matchDoc = await Match.findOne({ matchId: loopMatchId }).lean();
    assert.equal(matchDoc.status, 'live');
    assert.equal(matchDoc.cycle, 3);
    assert.equal(matchDoc.currentInnings, 1);

    // First ball of Cycle 3 is a FOUR => seq 41, scoreboard strictly 4/0 (0.1)
    forceFour = true;
    const cycle3Ball = await sim.tick();
    assert.equal(cycle3Ball.status, 'created');
    assert.equal(cycle3Ball.ball.cycle, 3);
    assert.equal(cycle3Ball.ball.seq, 41);
    assert.equal(cycle3Ball.ball.runs, 4);

    // Verify ALL 41 historical deliveries remain stored in MongoDB
    assert.equal(await Ball.countDocuments({ matchId: loopMatchId }), 41);

    // REST scoreboard shows ONLY Cycle 3 score
    detailRes = await (await fetch(`${httpBase}/api/matches/${loopMatchId}`)).json();
    assert.equal(detailRes.scoreboard.cycle, 3);
    assert.equal(detailRes.scoreboard.totalRuns, 4);
    assert.equal(detailRes.scoreboard.wickets, 0);
    assert.equal(detailRes.scoreboard.legalBalls, 1);
    assert.equal(detailRes.scoreboard.overs, '0.1');

    // REST history still exposes ALL deliveries across cycles 1, 2, and 3
    const restHistory = await (await fetch(`${httpBase}/api/matches/${loopMatchId}/balls?since=0`)).json();
    assert.equal(restHistory.balls.length, 41);
    assert.deepEqual(
      restHistory.balls.map((b) => b.seq),
      Array.from({ length: 41 }, (_, i) => i + 1)
    );

    // Live WebSocket client received every ball seamlessly across Cycles 1 -> 2 -> 3
    const liveMsgs = await allLivePromise;
    assert.deepEqual(
      liveMsgs.map((m) => m.seq),
      Array.from({ length: 41 }, (_, i) => i + 1)
    );
    assert.equal(liveMsgs[0].ball.cycle, 1);
    assert.equal(liveMsgs[19].ball.cycle, 1);
    assert.equal(liveMsgs[20].ball.cycle, 2);
    assert.equal(liveMsgs[39].ball.cycle, 2);
    assert.equal(liveMsgs[40].ball.cycle, 3);

    // Reconnecting WS client starting near end of Cycle 1 replays cleanly across Cycle 1 -> 2 -> 3
    const replayWs = new WebSocket(`${wsBase}/ws?matchId=${loopMatchId}&since=18`);
    const replayMsgsPromise = collectMessages(replayWs, 23);
    await waitForOpen(replayWs);
    const replayMsgs = await replayMsgsPromise;
    assert.deepEqual(
      replayMsgs.map((m) => m.seq),
      Array.from({ length: 23 }, (_, i) => 19 + i)
    );

    // Lease still actively owned by this simulator
    const lease = await SimulatorLease.findOne({ matchId: loopMatchId }).lean();
    assert.equal(lease.ownerId, sim.ownerId);

    // Restart recovery mid-Cycle 3 resumes cleanly at seq 42, cycle 3, innings 1
    await sim.stop();
    const restartedSim = new MatchSimulator({
      matchId: loopMatchId,
      useLease: true,
      loopForever: true,
      rng: () => 0.70,
      logger: silentLogger,
    });
    assert.equal(await restartedSim.acquireLease(), true);
    const recoveredBall = await restartedSim.tick();
    assert.equal(recoveredBall.ball.cycle, 3);
    assert.equal(recoveredBall.ball.seq, 42);
    await restartedSim.stop();

    liveWs.close();
    replayWs.close();
  });

  it('recovers a legacy completed match missing `cycle` into cycle 2 without deleting balls', async () => {
    // Insert raw legacy match & ball documents without `cycle` field
    await Match.collection.insertOne({
      matchId: legacyMatchId,
      title: 'Legacy Completed Demo',
      format: 'T20',
      status: 'completed',
      teamA: { name: 'India', shortCode: 'IND' },
      teamB: { name: 'Australia', shortCode: 'AUS' },
      venue: 'Legacy Ground',
      startTime: new Date(),
      currentInnings: 2,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await Ball.collection.insertOne({
      matchId: legacyMatchId,
      innings: 2,
      seq: 263,
      over: 19,
      ballInOver: 6,
      batter: 'Test Batter',
      bowler: 'Test Bowler',
      runs: 1,
      batterRuns: 1,
      extras: 0,
      extraType: 'none',
      isWicket: false,
      wicketType: null,
      dismissedBatter: null,
      commentary: 'Final ball of legacy cycle',
      createdAt: new Date(),
    });

    const sim = new MatchSimulator({
      matchId: legacyMatchId,
      useLease: false,
      loopForever: true,
      rng: () => 0.70,
      logger: silentLogger,
    });

    const firstNewBall = await sim.tick();
    assert.equal(firstNewBall.status, 'created');
    assert.equal(firstNewBall.ball.cycle, 2);
    assert.equal(firstNewBall.ball.innings, 1);
    assert.equal(firstNewBall.ball.seq, 264);

    // Legacy ball 263 is preserved untouched
    const legacyBalls = await Ball.find({ matchId: legacyMatchId }).sort({ seq: 1 }).lean();
    assert.deepEqual(legacyBalls.map((b) => b.seq), [263, 264]);

    // Scoreboard reflects only cycle 2 (4/0, 0.1)
    const detail = await (await fetch(`${httpBase}/api/matches/${legacyMatchId}`)).json();
    assert.equal(detail.match.status, 'live');
    assert.equal(detail.scoreboard.cycle, 2);
    assert.equal(detail.scoreboard.totalRuns, 4);
    assert.equal(detail.scoreboard.overs, '0.1');
  });
});
