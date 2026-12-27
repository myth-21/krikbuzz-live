import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAllMatchBalls, fetchMatchById } from '../services/matchService.js';
import { buildMatchWsUrl } from '../utils/wsUrl.js';

const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;
const SCOREBOARD_REFRESH_DEBOUNCE_MS = 150;

const insertBallOrdered = (list, nextBall) => {
  if (list.length === 0 || nextBall.seq > list[list.length - 1].seq) {
    return [...list, nextBall];
  }
  const next = [...list, nextBall];
  next.sort((a, b) => a.seq - b.seq);
  return next;
};

export const useLiveMatch = (matchId, { onChatMessage } = {}) => {
  const [match, setMatch] = useState(null);
  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [latestLiveSeq, setLatestLiveSeq] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isNotFound, setIsNotFound] = useState(false);
  const [error, setError] = useState('');
  const [connectionState, setConnectionState] = useState('connecting');
  const [reconnectAttempt, setReconnectAttempt] = useState(0);

  const seenSeqsRef = useRef(new Set());
  const lastSeqRef = useRef(0);
  const currentCycleRef = useRef(1);
  const currentInningsRef = useRef(1);
  const matchStatusRef = useRef('upcoming');

  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const refreshTimerRef = useRef(null);
  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);
  const backoffAttemptRef = useRef(0);
  const mountedRef = useRef(true);
  const sessionIdRef = useRef(0);
  const onChatMessageRef = useRef(onChatMessage);

  useEffect(() => {
    onChatMessageRef.current = onChatMessage;
  }, [onChatMessage]);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  const closeSocket = useCallback(() => {
    if (wsRef.current) {
      const socket = wsRef.current;
      wsRef.current = null;
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      if (
        socket.readyState === WebSocket.OPEN ||
        socket.readyState === WebSocket.CONNECTING
      ) {
        socket.close(1000, 'Leaving match centre');
      }
    }
  }, []);

  const refreshScoreboard = useCallback(async (sessionId) => {
    if (!matchId || !mountedRef.current || sessionId !== sessionIdRef.current) return;

    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      return;
    }

    refreshInFlightRef.current = true;
    try {
      const data = await fetchMatchById(matchId);
      if (!mountedRef.current || sessionId !== sessionIdRef.current) return;

      setMatch(data.match);
      setScoreboard(data.scoreboard);
      currentCycleRef.current = data.match.cycle ?? data.scoreboard?.cycle ?? 1;
      currentInningsRef.current = data.match.currentInnings ?? 1;
      matchStatusRef.current = data.match.status;
    } catch {
      // Keep the last authoritative scoreboard visible on transient refresh blips.
    } finally {
      refreshInFlightRef.current = false;
      if (refreshQueuedRef.current && mountedRef.current && sessionId === sessionIdRef.current) {
        refreshQueuedRef.current = false;
        refreshScoreboard(sessionId);
      }
    }
  }, [matchId]);

  const scheduleScoreboardRefresh = useCallback((sessionId, immediate = false) => {
    if (immediate) {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      refreshScoreboard(sessionId);
      return;
    }

    if (refreshTimerRef.current) return;
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      refreshScoreboard(sessionId);
    }, SCOREBOARD_REFRESH_DEBOUNCE_MS);
  }, [refreshScoreboard]);

  const connectWebSocket = useCallback((sessionId, isReconnect = false) => {
    if (!mountedRef.current || sessionId !== sessionIdRef.current || !matchId) return;

    closeSocket();
    setConnectionState(isReconnect ? 'reconnecting' : 'connecting');

    const url = buildMatchWsUrl(matchId, lastSeqRef.current);
    let socket;
    try {
      socket = new WebSocket(url);
    } catch {
      setConnectionState('error');
      return;
    }

    wsRef.current = socket;

    socket.onopen = () => {
      if (!mountedRef.current || sessionId !== sessionIdRef.current) {
        socket.close(1000, 'Stale session');
        return;
      }
      backoffAttemptRef.current = 0;
      setReconnectAttempt(0);
      setConnectionState(matchStatusRef.current === 'completed' ? 'completed' : 'live');
    };

    socket.onmessage = (event) => {
      if (!mountedRef.current || sessionId !== sessionIdRef.current) return;

      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg?.type === 'chat' && msg.message) {
        if (String(msg.matchId || '').toLowerCase() !== String(matchId).toLowerCase()) return;
        if (typeof onChatMessageRef.current === 'function') {
          onChatMessageRef.current(msg.message);
        }
        return;
      }

      if (msg?.type !== 'ball' || !msg.ball) return;
      if (String(msg.matchId || '').toLowerCase() !== String(matchId).toLowerCase()) return;

      const ball = msg.ball;
      const seq = Number(msg.seq ?? ball.seq);
      if (!Number.isInteger(seq) || seq < 1) return;

      if (seenSeqsRef.current.has(seq)) return;
      seenSeqsRef.current.add(seq);

      if (seq > lastSeqRef.current) {
        lastSeqRef.current = seq;
      }

      setBalls((prev) => insertBallOrdered(prev, { ...ball, seq }));
      setLatestLiveSeq(seq);

      // Authoritative backend scoreboard sync: refresh immediately on cycle/innings transitions,
      // otherwise coalesce bursts into a single lightweight request.
      const ballCycle = ball.cycle ?? 1;
      const ballInnings = ball.innings ?? 1;
      const boundaryChanged =
        ballCycle !== currentCycleRef.current || ballInnings !== currentInningsRef.current;

      scheduleScoreboardRefresh(sessionId, boundaryChanged);
    };

    socket.onerror = () => {
      if (!mountedRef.current || sessionId !== sessionIdRef.current) return;
      // onclose immediately follows onerror and handles reconnection backoff.
    };

    socket.onclose = (event) => {
      if (!mountedRef.current || sessionId !== sessionIdRef.current) return;
      wsRef.current = null;

      // Do not reconnect if intentionally closed or server shut down cleanly
      if (event.code === 1000) return;

      const attempt = backoffAttemptRef.current + 1;
      backoffAttemptRef.current = attempt;
      setReconnectAttempt(attempt);

      const delay = Math.min(INITIAL_BACKOFF_MS * 2 ** (attempt - 1), MAX_BACKOFF_MS);
      setConnectionState(attempt >= 5 ? 'error' : 'reconnecting');

      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null;
        connectWebSocket(sessionId, true);
      }, delay);
    };
  }, [matchId, closeSocket, scheduleScoreboardRefresh]);

  const loadInitialMatch = useCallback(async () => {
    const sessionId = sessionIdRef.current + 1;
    sessionIdRef.current = sessionId;

    clearTimers();
    closeSocket();

    seenSeqsRef.current = new Set();
    lastSeqRef.current = 0;
    backoffAttemptRef.current = 0;
    refreshQueuedRef.current = false;

    setIsLoading(true);
    setIsNotFound(false);
    setError('');
    setBalls([]);
    setLatestLiveSeq(null);
    setReconnectAttempt(0);
    setConnectionState('connecting');

    if (!matchId) {
      setIsNotFound(true);
      setIsLoading(false);
      return;
    }

    try {
      const [detailData, initialBalls] = await Promise.all([
        fetchMatchById(matchId),
        fetchAllMatchBalls(matchId),
      ]);

      if (!mountedRef.current || sessionId !== sessionIdRef.current) return;

      const dedupedBalls = [];
      for (const ball of initialBalls) {
        if (!seenSeqsRef.current.has(ball.seq)) {
          seenSeqsRef.current.add(ball.seq);
          dedupedBalls.push(ball);
          if (ball.seq > lastSeqRef.current) {
            lastSeqRef.current = ball.seq;
          }
        }
      }
      dedupedBalls.sort((a, b) => a.seq - b.seq);

      setMatch(detailData.match);
      setScoreboard(detailData.scoreboard);
      setBalls(dedupedBalls);

      currentCycleRef.current = detailData.match.cycle ?? detailData.scoreboard?.cycle ?? 1;
      currentInningsRef.current = detailData.match.currentInnings ?? 1;
      matchStatusRef.current = detailData.match.status;

      setIsLoading(false);

      // Connect WebSocket with exact lastSeq from REST history to prevent gaps/duplicates
      connectWebSocket(sessionId, false);
    } catch (err) {
      if (!mountedRef.current || sessionId !== sessionIdRef.current) return;

      if (err.status === 404) {
        setIsNotFound(true);
      } else {
        setError(err.message || 'Unable to load match data.');
      }
      setConnectionState('error');
      setIsLoading(false);
    }
  }, [matchId, clearTimers, closeSocket, connectWebSocket]);

  const manualReconnect = useCallback(() => {
    backoffAttemptRef.current = 0;
    setReconnectAttempt(0);
    if (match) {
      refreshScoreboard(sessionIdRef.current);
      connectWebSocket(sessionIdRef.current, true);
    } else {
      loadInitialMatch();
    }
  }, [match, refreshScoreboard, connectWebSocket, loadInitialMatch]);

  useEffect(() => {
    mountedRef.current = true;
    loadInitialMatch();

    return () => {
      mountedRef.current = false;
      sessionIdRef.current += 1;
      clearTimers();
      closeSocket();
    };
  }, [loadInitialMatch, clearTimers, closeSocket]);

  // Keep pill accurate if a live match transitions to completed
  const effectiveConnectionState =
    match?.status === 'completed' && connectionState === 'live'
      ? 'completed'
      : connectionState;

  return {
    match,
    scoreboard,
    balls,
    latestLiveSeq,
    isLoading,
    isNotFound,
    error,
    connectionState: effectiveConnectionState,
    reconnectAttempt,
    retry: loadInitialMatch,
    reconnect: manualReconnect,
  };
};
