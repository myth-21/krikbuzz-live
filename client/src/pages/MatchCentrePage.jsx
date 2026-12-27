import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { useLiveMatch } from '../hooks/useLiveMatch.js';
import { useMatchPredictions } from '../hooks/useMatchPredictions.js';
import { useMatchChat } from '../hooks/useMatchChat.js';
import ConnectionStatusPill from '../components/match/ConnectionStatusPill.jsx';
import ScoreboardHeader from '../components/match/ScoreboardHeader.jsx';
import BallCommentaryItem from '../components/match/BallCommentaryItem.jsx';
import PredictionPanel from '../components/match/PredictionPanel.jsx';
import PredictionHistory from '../components/match/PredictionHistory.jsx';
import MatchLeaderboard from '../components/match/MatchLeaderboard.jsx';
import FanChatPanel from '../components/match/FanChatPanel.jsx';

function MatchCentrePage() {
  const { id } = useParams();
  const { user, isAuthenticated } = useAuth();
  const chatHandlerRef = useRef(null);
  const {
    match,
    scoreboard,
    balls,
    latestLiveSeq,
    isLoading,
    isNotFound,
    error,
    connectionState,
    reconnectAttempt,
    retry,
    reconnect,
  } = useLiveMatch(id, {
    onChatMessage: (message) => chatHandlerRef.current?.(message),
  });

  const [scopeFilter, setScopeFilter] = useState('cycle'); // 'cycle' | 'all'
  const feedContainerRef = useRef(null);
  const autoScrollRef = useRef(true);

  const currentCycle = scoreboard?.cycle ?? match?.cycle ?? 1;
  const currentInnings = scoreboard?.currentInnings ?? match?.currentInnings ?? 1;

  const activeCycleInningsBalls = useMemo(
    () =>
      balls.filter(
        (b) => (b.cycle ?? 1) === currentCycle && b.innings === currentInnings
      ),
    [balls, currentCycle, currentInnings]
  );

  // Sync key shifts when cycle, innings, match status, completedOvers, or active-over-started flips.
  // Backend scoreboard exposes `legalBalls`, so derive completed overs directly from it.
  const completedOvers = Math.floor((scoreboard?.legalBalls ?? 0) / 6);
  const activeOverStarted = activeCycleInningsBalls.some((b) => b.over === completedOvers);
  const predictionSyncKey = match
    ? `${currentCycle}:${currentInnings}:${match.status}:${completedOvers}:${activeOverStarted ? 1 : 0}`
    : '';
  const hasUnsettledPredictions = useMemo(
    () => balls.length > 0,
    [balls.length]
  );

  const {
    currentOpportunity,
    history: predictionHistory,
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
    refreshPredictions,
    refreshLeaderboard,
  } = useMatchPredictions({
    matchId: match?.matchId ?? null,
    isAuthenticated,
    syncKey: predictionSyncKey,
    shouldSettleRefresh: hasUnsettledPredictions,
  });

  const {
    messages: chatMessages,
    isLoading: isLoadingChat,
    error: chatError,
    isSending: isSendingChat,
    sendError: chatSendError,
    sendErrorType: chatSendErrorType,
    sendMessage: sendChatMessage,
    clearSendError: clearChatSendError,
    handleIncomingChat,
    retry: retryChat,
  } = useMatchChat({
    matchId: match?.matchId ?? null,
    isAuthenticated,
  });

  chatHandlerRef.current = handleIncomingChat;

  const displayedBalls = useMemo(() => {
    if (scopeFilter === 'all') return balls;
    return balls.filter((b) => (b.cycle ?? 1) === currentCycle);
  }, [balls, scopeFilter, currentCycle]);

  const latestBall =
    displayedBalls.length > 0 ? displayedBalls[displayedBalls.length - 1] : null;
  const overallLatestBall = balls.length > 0 ? balls[balls.length - 1] : null;

  const hasMultipleCycles = useMemo(
    () => new Set(balls.map((b) => b.cycle ?? 1)).size > 1,
    [balls]
  );

  // Scroll the commentary container smoothly to the newest delivery when user is near the bottom
  useEffect(() => {
    const el = feedContainerRef.current;
    if (!el || !autoScrollRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [displayedBalls.length, scopeFilter]);

  const handleFeedScroll = () => {
    const el = feedContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    autoScrollRef.current = distanceFromBottom < 120;
  };

  const scrollToLatest = () => {
    const el = feedContainerRef.current;
    if (!el) return;
    autoScrollRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <div className="scoreboard-card rounded-3xl px-6 py-16 text-center">
        <p className="text-xl font-bold text-ink">Loading Live Match Centre...</p>
        <p className="mt-2 text-base text-ink-muted">
          Fetching the latest scoreboard and delivery history.
        </p>
      </div>
    );
  }

  if (isNotFound) {
    return (
      <section className="scoreboard-card mx-auto max-w-lg rounded-3xl px-6 py-14 text-center">
        <p className="text-sm font-bold uppercase tracking-widest text-gold">
          404 &middot; Match Not Found
        </p>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-ink">
          We couldn&rsquo;t find that match
        </h1>
        <p className="mt-3 text-base text-ink-secondary">
          No match exists with ID <strong className="font-mono text-ink">{id}</strong>.
        </p>
        <Link
          to="/matches"
          className="mt-7 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-pitch px-6 text-base font-bold text-pitch-ink transition hover:bg-pitch-hover"
        >
          Browse Live Matches
        </Link>
      </section>
    );
  }

  if (error || !match) {
    return (
      <section className="scoreboard-card mx-auto max-w-lg space-y-5 rounded-3xl p-8">
        <div
          role="alert"
          className="rounded-xl border-2 border-ball bg-ball-soft px-4 py-3 text-base font-semibold text-ball"
        >
          Error: {error || 'Unable to load this match.'}
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={retry}
            className="inline-flex min-h-[48px] cursor-pointer items-center rounded-xl bg-pitch px-6 text-base font-bold text-pitch-ink transition hover:bg-pitch-hover"
          >
            Retry
          </button>
          <Link
            to="/matches"
            className="inline-flex min-h-[48px] items-center rounded-xl border-2 border-line-strong bg-surface px-6 text-base font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
          >
            Back to Matches
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Bar: Back Link + Real-Time Connection State */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/matches"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
        >
          <span aria-hidden="true">&larr;</span>
          <span>All Matches</span>
        </Link>

        <ConnectionStatusPill
          state={connectionState}
          reconnectAttempt={reconnectAttempt}
          onReconnect={reconnect}
        />
      </div>

      {/* Authoritative Broadcast Scoreboard */}
      <ScoreboardHeader
        match={match}
        scoreboard={scoreboard}
        activeCycleBalls={activeCycleInningsBalls}
      />

      {/* Over Prediction & Live Match Leaderboard */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-7">
          <PredictionPanel
            match={match}
            scoreboard={scoreboard}
            activeCycleInningsBalls={activeCycleInningsBalls}
            isAuthenticated={isAuthenticated}
            currentOpportunity={currentOpportunity}
            isLoading={isLoadingPrediction}
            error={predictionError}
            isSubmitting={isSubmitting}
            submitError={submitError}
            submitSuccess={submitSuccess}
            onSubmit={submitPrediction}
            onRetry={refreshPredictions}
            onClearFeedback={clearFeedback}
          />

          <PredictionHistory
            isAuthenticated={isAuthenticated}
            history={predictionHistory}
            totalPoints={totalPoints}
            isLoading={isLoadingPrediction}
            error={predictionError}
            onRetry={refreshPredictions}
          />
        </div>

        <div className="space-y-6 lg:col-span-5">
          <MatchLeaderboard
            leaderboard={leaderboard}
            currentUserId={user?.id}
            isLoading={isLoadingLeaderboard}
            error={leaderboardError}
            onRetry={refreshLeaderboard}
          />

          <FanChatPanel
            messages={chatMessages}
            isLoading={isLoadingChat}
            error={chatError}
            isSending={isSendingChat}
            sendError={chatSendError}
            sendErrorType={chatSendErrorType}
            isAuthenticated={isAuthenticated}
            currentUserId={user?.id}
            connectionState={connectionState}
            onSendMessage={sendChatMessage}
            onClearSendError={clearChatSendError}
            onRetry={retryChat}
          />
        </div>
      </div>

      {/* Latest Delivery Spotlight */}
      {overallLatestBall && (
        <section aria-label="Latest Delivery" className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-widest text-pitch-text">
            Latest Delivery
          </h2>
          <ul className="list-none">
            <BallCommentaryItem
              ball={overallLatestBall}
              isLatest
              isFresh={latestLiveSeq === overallLatestBall.seq}
              showCycle={hasMultipleCycles}
            />
          </ul>
        </section>
      )}

      {/* Scrollable Ball-by-Ball Commentary Feed (Ascending Sequence Order) */}
      <section aria-labelledby="commentary-heading" className="scoreboard-card overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-muted px-6 py-4 sm:px-8">
          <div>
            <h2 id="commentary-heading" className="font-display text-2xl font-extrabold text-ink">
              Ball-by-Ball Commentary
            </h2>
            <p className="text-sm font-medium text-ink-muted">
              Ascending sequence order &middot; Showing {displayedBalls.length} deliver
              {displayedBalls.length === 1 ? 'y' : 'ies'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasMultipleCycles && (
              <div
                role="group"
                aria-label="Filter commentary by cycle"
                className="inline-flex rounded-xl border border-line bg-surface p-1"
              >
                <button
                  type="button"
                  onClick={() => setScopeFilter('cycle')}
                  aria-pressed={scopeFilter === 'cycle'}
                  className={`min-h-[36px] cursor-pointer rounded-lg px-3 text-sm font-bold transition ${
                    scopeFilter === 'cycle'
                      ? 'bg-pitch text-pitch-ink'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  Cycle {currentCycle}
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter('all')}
                  aria-pressed={scopeFilter === 'all'}
                  className={`min-h-[36px] cursor-pointer rounded-lg px-3 text-sm font-bold transition ${
                    scopeFilter === 'all'
                      ? 'bg-pitch text-pitch-ink'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  All History ({balls.length})
                </button>
              </div>
            )}

            {displayedBalls.length > 4 && (
              <button
                type="button"
                onClick={scrollToLatest}
                className="inline-flex min-h-[40px] cursor-pointer items-center rounded-xl border-2 border-line-strong bg-surface px-3.5 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
              >
                Jump to Latest &darr;
              </button>
            )}
          </div>
        </div>

        {displayedBalls.length === 0 ? (
          <div className="px-6 py-16 text-center sm:px-8">
            <h3 className="font-display text-xl font-bold text-ink">
              No deliveries recorded yet
            </h3>
            <p className="mx-auto mt-2 max-w-md text-base text-ink-secondary">
              {match.status === 'live'
                ? 'Waiting for the next delivery from the live stream...'
                : 'Commentary will appear here once deliveries are bowled.'}
            </p>
          </div>
        ) : (
          <div
            ref={feedContainerRef}
            onScroll={handleFeedScroll}
            className="max-h-[600px] overflow-y-auto px-4 py-5 sm:px-6"
          >
            <ol className="space-y-3">
              {displayedBalls.map((ball) => (
                <BallCommentaryItem
                  key={ball.seq}
                  ball={ball}
                  isLatest={latestBall?.seq === ball.seq}
                  isFresh={latestLiveSeq === ball.seq}
                  showCycle={scopeFilter === 'all' && hasMultipleCycles}
                />
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}

export default MatchCentrePage;
