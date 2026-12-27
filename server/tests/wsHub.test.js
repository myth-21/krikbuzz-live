import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import { MatchWebSocketHub, parseWsParams } from '../src/services/wsHub.js';

const makeBall = (matchId, seq, overrides = {}) => ({
  matchId,
  innings: 1,
  seq,
  over: Math.floor((seq - 1) / 6),
  ballInOver: ((seq - 1) % 6) + 1,
  batter: 'Rohit Sharma',
  bowler: 'Mitchell Starc',
  runs: 1,
  batterRuns: 1,
  extras: 0,
  extraType: 'none',
  isWicket: false,
  wicketType: null,
  dismissedBatter: null,
  commentary: `Delivery ${seq}`,
  createdAt: new Date('2026-12-24T12:00:00.000Z'),
  // Private/internal fields that MUST be stripped by toPublicBall
  _id: 'internal-object-id',
  __v: 0,
  password: 'must-never-leak',
  ...overrides,
});

const silentLogger = { log() {}, warn() {}, error() {} };

const waitForOpen = (ws) =>
  new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.OPEN) return resolve();
    ws.once('open', resolve);
    ws.once('error', reject);
  });

const waitForUpgradeRejection = (url) =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('unexpected-response', (_req, res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk.toString(); });
      res.on('end', () => {
        ws.terminate();
        resolve({ statusCode: res.statusCode, body });
      });
    });
    ws.once('open', () => {
      ws.terminate();
      reject(new Error(`Expected upgrade rejection for ${url}, but connection opened`));
    });
    ws.once('error', () => {
      // Handled via unexpected-response
    });
  });

const collectMessages = (ws, expectedCount) =>
  new Promise((resolve, reject) => {
    const messages = [];
    const onMessage = (raw) => {
      messages.push(JSON.parse(raw.toString()));
      if (messages.length >= expectedCount) {
        cleanup();
        resolve(messages);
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

const waitForClose = (ws) =>
  new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) return resolve({ code: 1006, reason: '' });
    ws.once('close', (code, reasonBuf) => {
      resolve({ code, reason: reasonBuf.toString() });
    });
  });

const createDeferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const createHarness = async (hubOptions = {}) => {
  const server = http.createServer();
  const hub = new MatchWebSocketHub({
    logger: silentLogger,
    heartbeatIntervalMs: 60000,
    ...hubOptions,
  });
  hub.attach(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const wsBase = `ws://127.0.0.1:${port}`;
  return { server, hub, wsBase };
};

describe('parseWsParams validation', () => {
  it('validates matchId and optional since parameter strictly', () => {
    assert.deepEqual(parseWsParams('/ws?matchId=demo'), {
      valid: true,
      matchId: 'demo',
      since: 0,
    });
    assert.deepEqual(parseWsParams('/ws?matchId=DEMO&since=42'), {
      valid: true,
      matchId: 'demo',
      since: 42,
    });
    assert.equal(parseWsParams('/other?matchId=demo').statusCode, 404);
    assert.equal(parseWsParams('/ws').statusCode, 400);
    assert.equal(parseWsParams('/ws?matchId=bad!id').statusCode, 400);
    assert.equal(parseWsParams('/ws?matchId=demo&since=-1').statusCode, 400);
    assert.equal(parseWsParams('/ws?matchId=demo&since=abc').statusCode, 400);
    assert.equal(parseWsParams('/ws?matchId=demo&since=1.5').statusCode, 400);
  });
});

describe('MatchWebSocketHub', () => {
  const cleanups = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      await fn();
    }
  });

  it('1. accepts a valid connection, emits exact public ball message format, and ignores client ball payloads', async () => {
    const store = new Map([['demo', [makeBall('demo', 1)]]]);
    const { server, hub, wsBase } = await createHarness({
      matchExists: async (id) => store.has(id),
      findBallsBatch: async ({ matchId, sinceSeq, limit }) =>
        (store.get(matchId) || []).filter((b) => b.seq > sinceSeq).slice(0, limit),
    });
    cleanups.push(async () => {
      await hub.close();
      await new Promise((r) => server.close(r));
    });

    const ws = new WebSocket(`${wsBase}/ws?matchId=demo`);
    const msgsPromise = collectMessages(ws, 1);
    await waitForOpen(ws);
    const [msg] = await msgsPromise;

    assert.equal(msg.type, 'ball');
    assert.equal(msg.seq, 1);
    assert.equal(msg.matchId, 'demo');
    assert.equal(msg.ball.seq, 1);
    assert.equal(msg.ball.matchId, 'demo');
    assert.equal(msg.ball.password, undefined);
    assert.equal(msg.ball._id, undefined);
    assert.equal(msg.ball.__v, undefined);

    // Client-supplied fake ball must never be rebroadcast
    const secondClient = new WebSocket(`${wsBase}/ws?matchId=demo&since=1`);
    await waitForOpen(secondClient);
    const receivedOnSecond = [];
    const liveMsgPromise = collectMessages(secondClient, 1);
    secondClient.on('message', (raw) => {
      receivedOnSecond.push(JSON.parse(raw.toString()).seq);
    });
    ws.send(JSON.stringify(makeBall('demo', 999)));

    hub.publishBall(makeBall('demo', 2));
    const [nextMsg] = await liveMsgPromise;
    assert.equal(nextMsg.seq, 2);
    assert.deepEqual(receivedOnSecond, [2]);

    ws.close();
    secondClient.close();
  });

  it('2 & 3. rejects missing, invalid, or nonexistent matchId and invalid since values', async () => {
    const { server, hub, wsBase } = await createHarness({
      matchExists: async (id) => id === 'demo',
      findBallsBatch: async () => [],
    });
    cleanups.push(async () => {
      await hub.close();
      await new Promise((r) => server.close(r));
    });

    const missing = await waitForUpgradeRejection(`${wsBase}/ws`);
    assert.equal(missing.statusCode, 400);

    const invalidId = await waitForUpgradeRejection(`${wsBase}/ws?matchId=bad$id`);
    assert.equal(invalidId.statusCode, 400);

    const unknown = await waitForUpgradeRejection(`${wsBase}/ws?matchId=unknown-match`);
    assert.equal(unknown.statusCode, 404);

    const negativeSince = await waitForUpgradeRejection(`${wsBase}/ws?matchId=demo&since=-5`);
    assert.equal(negativeSince.statusCode, 400);

    const textSince = await waitForUpgradeRejection(`${wsBase}/ws?matchId=demo&since=oops`);
    assert.equal(textSince.statusCode, 400);

    const wrongPath = await waitForUpgradeRejection(`${wsBase}/invalid?matchId=demo`);
    assert.equal(wrongPath.statusCode, 404);
  });

  it('4 & 5. broadcasts live balls to multiple clients and enforces strict match isolation', async () => {
    const { server, hub, wsBase } = await createHarness({
      matchExists: async (id) => id === 'match-a' || id === 'match-b',
      findBallsBatch: async () => [],
    });
    cleanups.push(async () => {
      await hub.close();
      await new Promise((r) => server.close(r));
    });

    const a1 = new WebSocket(`${wsBase}/ws?matchId=match-a`);
    const a2 = new WebSocket(`${wsBase}/ws?matchId=match-a`);
    const b1 = new WebSocket(`${wsBase}/ws?matchId=match-b`);

    await Promise.all([waitForOpen(a1), waitForOpen(a2), waitForOpen(b1)]);

    const a1Msgs = collectMessages(a1, 2);
    const a2Msgs = collectMessages(a2, 2);
    const b1Msgs = collectMessages(b1, 1);

    // Wait for replay completion before publishing live (replay returns [])
    await new Promise((resolve) => setImmediate(resolve));

    hub.publishBall(makeBall('match-a', 1));
    hub.publishBall(makeBall('match-b', 10));
    hub.publishBall(makeBall('match-a', 2));

    const [resA1, resA2, resB1] = await Promise.all([a1Msgs, a2Msgs, b1Msgs]);
    assert.deepEqual(resA1.map((m) => [m.matchId, m.seq]), [['match-a', 1], ['match-a', 2]]);
    assert.deepEqual(resA2.map((m) => [m.matchId, m.seq]), [['match-a', 1], ['match-a', 2]]);
    assert.deepEqual(resB1.map((m) => [m.matchId, m.seq]), [['match-b', 10]]);

    a1.close();
    a2.close();
    b1.close();
  });

  it('6. replays missed balls in ascending order across multiple batches from since', async () => {
    const history = [1, 2, 3, 4, 5, 6, 7].map((s) => makeBall('demo', s));
    const { server, hub, wsBase } = await createHarness({
      replayBatchSize: 2,
      matchExists: async () => true,
      findBallsBatch: async ({ sinceSeq, limit }) =>
        history.filter((b) => b.seq > sinceSeq).slice(0, limit),
    });
    cleanups.push(async () => {
      await hub.close();
      await new Promise((r) => server.close(r));
    });

    const ws = new WebSocket(`${wsBase}/ws?matchId=demo&since=3`);
    const msgsPromise = collectMessages(ws, 4);
    await waitForOpen(ws);

    const msgs = await msgsPromise;
    assert.deepEqual(
      msgs.map((m) => m.seq),
      [4, 5, 6, 7]
    );
    ws.close();
  });

  it('7, 8 & 9. handles replay-to-live race condition with zero drops, zero duplicates, and strict ordering', async () => {
    const queryStarted = createDeferred();
    const releaseQuery = createDeferred();
    let callCount = 0;

    const { server, hub, wsBase } = await createHarness({
      replayBatchSize: 2,
      matchExists: async () => true,
      findBallsBatch: async ({ sinceSeq, limit }) => {
        callCount += 1;
        if (callCount === 1) {
          queryStarted.resolve();
          await releaseQuery.promise;
          return [makeBall('demo', 2), makeBall('demo', 3)].filter((b) => b.seq > sinceSeq);
        }
        return [makeBall('demo', 4)].filter((b) => b.seq > sinceSeq).slice(0, limit);
      },
    });
    cleanups.push(async () => {
      await hub.close();
      await new Promise((r) => server.close(r));
    });

    const ws = new WebSocket(`${wsBase}/ws?matchId=demo&since=1`);
    const receivedPromise = collectMessages(ws, 5);
    await waitForOpen(ws);

    // Pause right inside the first historical DB query
    await queryStarted.promise;

    // Publish live deliveries WHILE replay is suspended:
    // - seq 3 overlaps historical replay (must be deduplicated)
    // - seq 4 overlaps batch 2 (must be deduplicated)
    // - seq 5 & 6 arrive only during replay (must be buffered and drained in order)
    hub.publishBall(makeBall('demo', 5));
    hub.publishBall(makeBall('demo', 3));
    hub.publishBall(makeBall('demo', 4));
    hub.publishBall(makeBall('demo', 6));

    // Duplicate seq published again must also be dropped
    hub.publishBall(makeBall('demo', 5));

    // Release replay query so handoff completes
    releaseQuery.resolve();

    const received = await receivedPromise;
    assert.deepEqual(
      received.map((m) => m.seq),
      [2, 3, 4, 5, 6]
    );

    ws.close();
  });

  it('10. cleans up rooms and connection counts on client disconnect', async () => {
    const { server, hub, wsBase } = await createHarness({
      matchExists: async () => true,
      findBallsBatch: async () => [],
    });
    cleanups.push(async () => {
      await hub.close();
      await new Promise((r) => server.close(r));
    });

    const ws = new WebSocket(`${wsBase}/ws?matchId=demo`);
    await waitForOpen(ws);
    assert.equal(hub.getClientCount('demo'), 1);
    assert.equal(hub.getClientCount(), 1);

    // Wait directly on the server-side socket's close event (event-driven, zero sleeps)
    const [serverClient] = hub.rooms.get('demo');
    const serverClosed = new Promise((resolve) => {
      serverClient.ws.once('close', () => setImmediate(resolve));
    });

    const clientClosed = waitForClose(ws);
    ws.close();
    await Promise.all([clientClosed, serverClosed]);

    assert.equal(hub.getClientCount('demo'), 0);
    assert.equal(hub.getClientCount(), 0);
    assert.equal(hub.rooms.size, 0);
  });

  it('11. gracefully closes active connections and rejects new upgrades on shutdown', async () => {
    const { server, hub, wsBase } = await createHarness({
      matchExists: async () => true,
      findBallsBatch: async () => [],
    });
    cleanups.push(async () => {
      await new Promise((r) => server.close(r));
    });

    const ws = new WebSocket(`${wsBase}/ws?matchId=demo`);
    await waitForOpen(ws);

    const closedPromise = waitForClose(ws);
    await hub.close();
    const { code } = await closedPromise;
    assert.equal(code, 1001);
    assert.equal(hub.getClientCount(), 0);
  });

  it('12. terminates overflowing slow clients without disrupting healthy clients', async () => {
    const queryStarted = createDeferred();
    const releaseQuery = createDeferred();

    const { server, hub, wsBase } = await createHarness({
      maxBufferSize: 2,
      matchExists: async () => true,
      findBallsBatch: async ({ sinceSeq }) => {
        if (sinceSeq === 0) {
          queryStarted.resolve();
          await releaseQuery.promise;
        }
        return [];
      },
    });
    cleanups.push(async () => {
      await hub.close();
      await new Promise((r) => server.close(r));
    });

    // Healthy client connects at since=10 (skips deferred query and stays open)
    const healthy = new WebSocket(`${wsBase}/ws?matchId=demo&since=10`);
    const healthyMsg = collectMessages(healthy, 1);
    await waitForOpen(healthy);

    // Slow client connects at since=0 and pauses inside replay
    const slow = new WebSocket(`${wsBase}/ws?matchId=demo&since=0`);
    const slowClose = waitForClose(slow);
    await waitForOpen(slow);
    await queryStarted.promise;

    // Overflow slow client's replay buffer (> 2) without affecting healthy client
    assert.doesNotThrow(() => {
      hub.publishBall(makeBall('demo', 11));
      hub.publishBall(makeBall('demo', 12));
      hub.publishBall(makeBall('demo', 13));
    });

    const slowResult = await slowClose;
    assert.equal(slowResult.code, 1013);
    const [firstHealthy] = await healthyMsg;
    assert.equal(firstHealthy.seq, 11);
    assert.equal(hub.getClientCount(), 1);
    releaseQuery.resolve();
    healthy.close();
  });
});
