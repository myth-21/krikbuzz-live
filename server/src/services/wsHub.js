import { WebSocket, WebSocketServer } from 'ws';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { toBallMessage } from '../utils/ballSerializer.js';
import { toChatWsEvent } from '../models/ChatMessage.js';

const MATCH_ID_REGEX = /^[a-z0-9][a-z0-9-_]{1,63}$/;
const NON_NEG_INT_REGEX = /^\d+$/;

const DEFAULT_PATH = '/ws';
const DEFAULT_HEARTBEAT_INTERVAL_MS = 30000;
const DEFAULT_REPLAY_BATCH_SIZE = 100;
const DEFAULT_MAX_CONNECTIONS = 500;
const DEFAULT_MAX_CONNECTIONS_PER_MATCH = 200;
const DEFAULT_MAX_PAYLOAD_BYTES = 1024;
const DEFAULT_MAX_BUFFER_SIZE = 2000;
const DEFAULT_MAX_BUFFERED_AMOUNT = 1024 * 1024; // 1 MB backpressure guard

const rejectUpgrade = (socket, statusCode, message) => {
  const statusText =
    statusCode === 400
      ? 'Bad Request'
      : statusCode === 404
        ? 'Not Found'
        : statusCode === 429
          ? 'Too Many Requests'
          : 'Service Unavailable';

  const body = JSON.stringify({ error: message });
  socket.write(
    `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
      'Content-Type: application/json\r\n' +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      'Connection: close\r\n' +
      '\r\n' +
      body
  );
  socket.destroy();
};

const defaultMatchExists = async (matchId) => Boolean(await Match.exists({ matchId }));

const defaultFindBallsBatch = async ({ matchId, sinceSeq, limit }) =>
  Ball.find({ matchId, seq: { $gt: sinceSeq } })
    .sort({ seq: 1 })
    .limit(limit)
    .lean();

export const parseWsParams = (rawUrl) => {
  let url;
  try {
    url = new URL(rawUrl || '/', 'http://localhost');
  } catch {
    return { valid: false, statusCode: 400, error: 'Malformed request URL.' };
  }

  if (url.pathname !== DEFAULT_PATH) {
    return { valid: false, statusCode: 404, error: 'WebSocket endpoint not found.' };
  }

  const rawMatchId = url.searchParams.get('matchId');
  if (!rawMatchId || !rawMatchId.trim()) {
    return { valid: false, statusCode: 400, error: 'Query parameter "matchId" is required.' };
  }

  const matchId = rawMatchId.trim().toLowerCase();
  if (!MATCH_ID_REGEX.test(matchId)) {
    return { valid: false, statusCode: 400, error: 'Invalid "matchId" format.' };
  }

  const rawSince = url.searchParams.get('since');
  let since = 0;
  if (rawSince !== null && rawSince !== '') {
    const trimmed = rawSince.trim();
    if (!NON_NEG_INT_REGEX.test(trimmed)) {
      return {
        valid: false,
        statusCode: 400,
        error: 'Query parameter "since" must be a non-negative integer.',
      };
    }
    since = Number(trimmed);
    if (!Number.isSafeInteger(since) || since < 0) {
      return {
        valid: false,
        statusCode: 400,
        error: 'Query parameter "since" must be a non-negative integer.',
      };
    }
  }

  return { valid: true, matchId, since };
};

export class MatchWebSocketHub {
  constructor({
    heartbeatIntervalMs = DEFAULT_HEARTBEAT_INTERVAL_MS,
    replayBatchSize = DEFAULT_REPLAY_BATCH_SIZE,
    maxConnections = DEFAULT_MAX_CONNECTIONS,
    maxConnectionsPerMatch = DEFAULT_MAX_CONNECTIONS_PER_MATCH,
    maxPayloadBytes = DEFAULT_MAX_PAYLOAD_BYTES,
    maxBufferSize = DEFAULT_MAX_BUFFER_SIZE,
    maxBufferedAmount = DEFAULT_MAX_BUFFERED_AMOUNT,
    matchExists = defaultMatchExists,
    findBallsBatch = defaultFindBallsBatch,
    logger = console,
  } = {}) {
    this.heartbeatIntervalMs = Math.max(50, heartbeatIntervalMs);
    this.replayBatchSize = Math.max(1, replayBatchSize);
    this.maxConnections = maxConnections;
    this.maxConnectionsPerMatch = maxConnectionsPerMatch;
    this.maxPayloadBytes = maxPayloadBytes;
    this.maxBufferSize = maxBufferSize;
    this.maxBufferedAmount = maxBufferedAmount;
    this.matchExists = matchExists;
    this.findBallsBatch = findBallsBatch;
    this.logger = logger;

    /** @type {Map<string, Set<object>>} */
    this.rooms = new Map();
    this.totalConnections = 0;
    this.server = null;
    this.wss = null;
    this.heartbeatTimer = null;
    this.upgradeHandler = null;
    this.isClosing = false;
  }

  attach(httpServer) {
    if (this.wss) {
      throw new Error('WebSocket hub is already attached.');
    }

    this.server = httpServer;
    this.isClosing = false;
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: this.maxPayloadBytes,
    });

    this.upgradeHandler = (req, socket, head) => {
      this._handleUpgrade(req, socket, head).catch((error) => {
        this.logger.error?.(`[ws] Upgrade error: ${error.message}`);
        if (!socket.destroyed) {
          rejectUpgrade(socket, 503, 'WebSocket service unavailable.');
        }
      });
    };

    httpServer.on('upgrade', this.upgradeHandler);
    this._startHeartbeat();
    setActiveWsHub(this);
    return this;
  }

  async _handleUpgrade(req, socket, head) {
    if (this.isClosing) {
      rejectUpgrade(socket, 503, 'Server is shutting down.');
      return;
    }

    const parsed = parseWsParams(req.url);
    if (!parsed.valid) {
      rejectUpgrade(socket, parsed.statusCode, parsed.error);
      return;
    }

    const { matchId, since } = parsed;

    if (this.totalConnections >= this.maxConnections) {
      rejectUpgrade(socket, 429, 'Maximum WebSocket connections reached.');
      return;
    }

    const roomSize = this.rooms.get(matchId)?.size || 0;
    if (roomSize >= this.maxConnectionsPerMatch) {
      rejectUpgrade(socket, 429, `Maximum connections reached for match "${matchId}".`);
      return;
    }

    let exists = false;
    try {
      exists = await this.matchExists(matchId);
    } catch (error) {
      this.logger.error?.(`[ws] Match lookup failed for "${matchId}": ${error.message}`);
      rejectUpgrade(socket, 503, 'Unable to verify match availability.');
      return;
    }

    if (!exists) {
      rejectUpgrade(socket, 404, `Match not found: ${matchId}`);
      return;
    }

    // Re-check limits/shutdown after the async match lookup
    if (this.isClosing || socket.destroyed) {
      if (!socket.destroyed) {
        rejectUpgrade(socket, 503, 'Server is shutting down.');
      }
      return;
    }

    if (this.totalConnections >= this.maxConnections) {
      rejectUpgrade(socket, 429, 'Maximum WebSocket connections reached.');
      return;
    }

    const currentRoomSize = this.rooms.get(matchId)?.size || 0;
    if (currentRoomSize >= this.maxConnectionsPerMatch) {
      rejectUpgrade(socket, 429, `Maximum connections reached for match "${matchId}".`);
      return;
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this._onConnection(ws, matchId, since);
    });
  }

  _onConnection(ws, matchId, since) {
    // 1. Register subscriber immediately & start buffering BEFORE any async replay query.
    const client = {
      ws,
      matchId,
      mode: 'replaying',
      buffer: [],
      chatBuffer: [],
      lastSentSeq: since,
      isAlive: true,
      closed: false,
    };

    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    this.rooms.get(matchId).add(client);
    this.totalConnections += 1;

    ws.on('pong', () => {
      client.isAlive = true;
    });

    // Clients are read-only subscribers — never trust or rebroadcast client-sent ball payloads.
    ws.on('message', () => {
      // Intentionally ignored.
    });

    const handleDisconnect = () => this._removeClient(client);
    ws.on('close', handleDisconnect);
    ws.on('error', (error) => {
      this.logger.warn?.(`[ws] Client socket error (${matchId}): ${error.message}`);
      this._removeClient(client);
    });

    // 2. Run replay -> buffer drain -> live handoff asynchronously without blocking other clients.
    this._replayAndHandoff(client, since).catch((error) => {
      this.logger.error?.(`[ws] Replay failed for "${matchId}": ${error.message}`);
      this._safeCloseClient(client, 1011, 'Replay failed');
    });
  }

  async _replayAndHandoff(client, since) {
    let cursor = since;

    // 2 & 3. Query historical balls in ascending seq batches and send in order.
    while (!client.closed && !this.isClosing) {
      const batch = await this.findBallsBatch({
        matchId: client.matchId,
        sinceSeq: cursor,
        limit: this.replayBatchSize,
      });

      if (client.closed || this.isClosing) return;

      if (!Array.isArray(batch) || batch.length === 0) {
        break;
      }

      for (const ball of batch) {
        if (client.closed || this.isClosing) return;
        const message = toBallMessage(ball);
        if (message.seq > client.lastSentSeq) {
          const sent = this._sendJson(client, message);
          if (!sent) return;
          client.lastSentSeq = message.seq;
          cursor = message.seq;
        }
      }

      if (batch.length < this.replayBatchSize) {
        break;
      }
    }

    if (client.closed || this.isClosing) return;

    // 4, 5 & 6. Atomically (no awaits) drain buffered live ball events, deduplicate by seq,
    // send in ascending order, drain any buffered chat events, and switch to live mode.
    const pending = client.buffer;
    const pendingChats = client.chatBuffer;
    client.buffer = [];
    client.chatBuffer = [];

    if (pending.length > 0) {
      pending.sort((a, b) => a.seq - b.seq);
      for (const item of pending) {
        if (client.closed || this.isClosing) return;
        if (item.seq > client.lastSentSeq) {
          const sent = this._sendRaw(client, item.payload, item.seq);
          if (!sent) return;
          client.lastSentSeq = item.seq;
        }
      }
    }

    if (pendingChats.length > 0) {
      for (const chatPayload of pendingChats) {
        if (client.closed || this.isClosing) return;
        const sent = this._sendRaw(client, chatPayload, 'chat');
        if (!sent) return;
      }
    }

    client.mode = 'live';
  }

  _sendJson(client, message) {
    return this._sendRaw(client, JSON.stringify(message), message.seq);
  }

  _sendRaw(client, payload, seq) {
    if (client.closed || client.ws.readyState !== WebSocket.OPEN) {
      return false;
    }

    if (client.ws.bufferedAmount > this.maxBufferedAmount) {
      this.logger.warn?.(
        `[ws] Terminating slow client on match "${client.matchId}" (bufferedAmount=${client.ws.bufferedAmount})`
      );
      this._terminateClient(client);
      return false;
    }

    try {
      client.ws.send(payload);
      return true;
    } catch (error) {
      this.logger.warn?.(
        `[ws] Failed sending seq=${seq} on match "${client.matchId}": ${error.message}`
      );
      this._terminateClient(client);
      return false;
    }
  }

  /**
   * Publishes a successfully persisted Ball document to all clients watching its match.
   * Non-blocking: slow or broken sockets never throw into or delay the simulator.
   */
  publishBall(ball) {
    if (!ball || !ball.matchId) return;

    const matchId = ball.matchId.toLowerCase();
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    const message = toBallMessage(ball);
    const payload = JSON.stringify(message);

    // Snapshot iteration so safe disconnects during send don't break traversal
    for (const client of Array.from(room)) {
      if (client.closed) continue;

      if (client.mode === 'replaying') {
        if (message.seq > client.lastSentSeq) {
          if (client.buffer.length >= this.maxBufferSize) {
            this.logger.warn?.(
              `[ws] Replay buffer overflow for client on "${matchId}". Closing connection.`
            );
            this._safeCloseClient(client, 1013, 'Replay buffer overflow');
          } else {
            client.buffer.push({ seq: message.seq, payload });
          }
        }
        continue;
      }

      if (message.seq <= client.lastSentSeq) continue;

      const sent = this._sendRaw(client, payload, message.seq);
      if (sent) {
        client.lastSentSeq = message.seq;
      }
    }
  }

  /**
   * Publishes an approved public ChatMessage to all clients watching its match.
   * Completely isolated from `ball` sequence numbers and replay buffers.
   * Non-blocking: slow or broken sockets never throw into the caller.
   */
  publishChat(publicMessage) {
    if (!publicMessage || !publicMessage.matchId || !publicMessage.id) return;

    const matchId = String(publicMessage.matchId).toLowerCase();
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    const payload = JSON.stringify(toChatWsEvent(publicMessage));

    for (const client of Array.from(room)) {
      if (client.closed) continue;

      if (client.mode === 'replaying') {
        if (client.chatBuffer.length < this.maxBufferSize) {
          client.chatBuffer.push(payload);
        }
        continue;
      }

      this._sendRaw(client, payload, 'chat');
    }
  }

  _startHeartbeat() {
    if (this.heartbeatTimer) return;

    this.heartbeatTimer = setInterval(() => {
      for (const room of this.rooms.values()) {
        for (const client of Array.from(room)) {
          if (!client.isAlive) {
            this._terminateClient(client);
            continue;
          }
          client.isAlive = false;
          try {
            if (client.ws.readyState === WebSocket.OPEN) {
              client.ws.ping();
            }
          } catch {
            this._terminateClient(client);
          }
        }
      }
    }, this.heartbeatIntervalMs);

    if (typeof this.heartbeatTimer.unref === 'function') {
      this.heartbeatTimer.unref();
    }
  }

  _removeClient(client) {
    if (client.closed) return;
    client.closed = true;
    client.buffer = [];
    client.chatBuffer = [];

    const room = this.rooms.get(client.matchId);
    if (room) {
      room.delete(client);
      if (room.size === 0) {
        this.rooms.delete(client.matchId);
      }
    }

    this.totalConnections = Math.max(0, this.totalConnections - 1);
  }

  _safeCloseClient(client, code = 1000, reason = '') {
    this._removeClient(client);
    try {
      if (
        client.ws.readyState === WebSocket.OPEN ||
        client.ws.readyState === WebSocket.CONNECTING
      ) {
        client.ws.close(code, reason);
      }
    } catch {
      try {
        client.ws.terminate();
      } catch {
        // Ignore
      }
    }
  }

  _terminateClient(client) {
    this._removeClient(client);
    try {
      client.ws.terminate();
    } catch {
      // Ignore
    }
  }

  getClientCount(matchId) {
    if (matchId) {
      return this.rooms.get(matchId.toLowerCase())?.size || 0;
    }
    return this.totalConnections;
  }

  async close() {
    this.isClosing = true;

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    if (this.server && this.upgradeHandler) {
      this.server.removeListener('upgrade', this.upgradeHandler);
      this.upgradeHandler = null;
    }

    for (const room of Array.from(this.rooms.values())) {
      for (const client of Array.from(room)) {
        this._safeCloseClient(client, 1001, 'Server shutting down');
      }
    }
    this.rooms.clear();
    this.totalConnections = 0;

    if (this.wss) {
      await new Promise((resolve) => {
        this.wss.close(() => resolve());
      });
      this.wss = null;
    }
    this.server = null;
  }
}

export const matchWsHub = new MatchWebSocketHub();

let activeWsHub = matchWsHub;

export const setActiveWsHub = (hub) => {
  if (hub) {
    activeWsHub = hub;
  }
};

export const getActiveWsHub = () => activeWsHub;
