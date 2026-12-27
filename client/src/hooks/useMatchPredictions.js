import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchCurrentPrediction,
  fetchMatchLeaderboard,
  fetchMyPredictions,
  submitMatchPrediction,
} from '../services/predictionService.js';

const POST_SETTLE_REFRESH_MS = 1000;

/**
 * Manages authenticated prediction opportunity, personal prediction history,
 * and public match leaderboard with live-delivery-driven refreshes.
 */
export const useMatchPredictions = ({
  matchId,
  isAuthenticated,
  syncKey,
  shouldSettleRefresh = false,
}) => {
  const [currentOpportunity, setCurrentOpportunity] = useState(null);
  const [history, setHistory] = useState([]);
  const [totalPoints, setTotalPoints] = useState(0);
  const [isLoadingPrediction, setIsLoadingPrediction] = useState(false);
  const [predictionError, setPredictionError] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');

  const [leaderboard, setLeaderboard] = useState([]);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState('');

  const mountedRef = useRef(true);
  const settleTimerRef = useRef(null);
  const latestSyncKeyRef = useRef('');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, []);

  const refreshLeaderboard = useCallback(
    async ({ silent = false } = {}) => {
      if (!matchId) return;
      if (!silent) {
        setIsLoadingLeaderboard(true);
      }
      setLeaderboardError('');

      try {
        const data = await fetchMatchLeaderboard(matchId);
        if (!mountedRef.current) return;
        setLeaderboard(Array.isArray(data.leaderboard) ? data.leaderboard : []);
      } catch (err) {
        if (!mountedRef.current) return;
        if (!silent) {
          setLeaderboardError(err.message || 'Unable to load the leaderboard.');
        }
      } finally {
        if (mountedRef.current) {
          setIsLoadingLeaderboard(false);
        }
      }
    },
    [matchId]
  );

  const refreshPredictions = useCallback(
    async ({ silent = false } = {}) => {
      if (!matchId || !isAuthenticated) {
        setCurrentOpportunity(null);
        setHistory([]);
        setTotalPoints(0);
        setPredictionError('');
        setIsLoadingPrediction(false);
        return;
      }

      if (!silent) {
        setIsLoadingPrediction(true);
      }
      setPredictionError('');

      try {
        const [currentData, historyData] = await Promise.all([
          fetchCurrentPrediction(matchId),
          fetchMyPredictions(matchId),
        ]);
        if (!mountedRef.current) return;
        setCurrentOpportunity(currentData);
        setHistory(Array.isArray(historyData.predictions) ? historyData.predictions : []);
        setTotalPoints(typeof historyData.totalPoints === 'number' ? historyData.totalPoints : 0);
      } catch (err) {
        if (!mountedRef.current) return;
        if (!silent) {
          setPredictionError(err.message || 'Unable to load predictions.');
        }
      } finally {
        if (mountedRef.current) {
          setIsLoadingPrediction(false);
        }
      }
    },
    [matchId, isAuthenticated]
  );

  // Initial load whenever matchId or authentication status changes
  useEffect(() => {
    setSubmitError('');
    setSubmitSuccess('');
    latestSyncKeyRef.current = syncKey || '';
    refreshLeaderboard({ silent: false });
    refreshPredictions({ silent: false });
  }, [matchId, isAuthenticated, refreshLeaderboard, refreshPredictions]);

  // Refresh cleanly when live match state transitions to a new over/innings/cycle
  useEffect(() => {
    if (!syncKey || syncKey === latestSyncKeyRef.current) return;
    latestSyncKeyRef.current = syncKey;

    refreshLeaderboard({ silent: true });
    if (isAuthenticated) {
      refreshPredictions({ silent: true });
    }

    // Backend scoring runs asynchronously after ball persistence; follow up once
    // after a short settle delay so newly scored points and ranks appear automatically.
    if (shouldSettleRefresh) {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = setTimeout(() => {
        settleTimerRef.current = null;
        if (!mountedRef.current) return;
        refreshLeaderboard({ silent: true });
        if (isAuthenticated) {
          refreshPredictions({ silent: true });
        }
      }, POST_SETTLE_REFRESH_MS);
    }
  }, [syncKey, shouldSettleRefresh, isAuthenticated, refreshLeaderboard, refreshPredictions]);

  const submitPrediction = useCallback(
    async ({ innings, over, bucket }) => {
      if (!matchId || !isAuthenticated) {
        return { ok: false, error: 'Please log in to submit a prediction.' };
      }

      setIsSubmitting(true);
      setSubmitError('');
      setSubmitSuccess('');

      try {
        const result = await submitMatchPrediction(matchId, { innings, over, bucket });
        if (!mountedRef.current) return { ok: false };

        setSubmitSuccess(
          `Prediction locked in: ${bucket} runs for Innings ${innings}, Over ${over + 1}.`
        );

        await Promise.all([
          refreshPredictions({ silent: true }),
          refreshLeaderboard({ silent: true }),
        ]);

        return { ok: true, prediction: result.prediction };
      } catch (err) {
        if (!mountedRef.current) return { ok: false };
        const message = err.message || 'Unable to submit your prediction.';
        setSubmitError(message);

        // Sync back with authoritative backend state after duplicate/late rejection
        await refreshPredictions({ silent: true });
        return { ok: false, error: message, status: err.status };
      } finally {
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [matchId, isAuthenticated, refreshPredictions, refreshLeaderboard]
  );

  const clearFeedback = useCallback(() => {
    setSubmitError('');
    setSubmitSuccess('');
  }, []);

  return {
    currentOpportunity,
    history,
    totalPoints,
    isLoadingPrediction,
    predictionError,
    isSubmitting,
    submitError,
    submitSuccess,
    leaderboard,
    isLoadingLeaderboard,
    leaderboardError,
    submitPrediction,
    clearFeedback,
    refreshPredictions: () => refreshPredictions({ silent: false }),
    refreshLeaderboard: () => refreshLeaderboard({ silent: false }),
  };
};
