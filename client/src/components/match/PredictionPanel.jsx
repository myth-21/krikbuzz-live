import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const BUCKETS = [
  { value: '0-5', label: '0–5', hint: 'Tight over / wicket' },
  { value: '6-10', label: '6–10', hint: 'Steady scoring' },
  { value: '11+', label: '11+', hint: 'Big hitting over' },
];

const formatBucketLabel = (bucket) => (bucket === '0-5' ? '0–5' : bucket === '6-10' ? '6–10' : bucket);

const LOCK_REASON_MESSAGES = {
  match_completed: 'This match is completed. Predictions are closed.',
  innings_completed: 'This innings has ended. Waiting for the next innings to begin.',
  final_over_in_progress: 'The final over of this innings is already underway.',
  already_predicted: 'You have already locked in your prediction for this over.',
};

const getGuestDisplayOver = (match, scoreboard, activeCycleInningsBalls) => {
  if (!match || match.status === 'completed') {
    return { over: null, reason: 'match_completed' };
  }
  const completedOvers = Math.floor((scoreboard?.legalBalls ?? 0) / 6);
  const maxOvers = match.format === 'T20' ? 20 : match.format === 'ODI' ? 50 : null;
  if ((scoreboard?.wickets ?? 0) >= 10 || (maxOvers !== null && completedOvers >= maxOvers)) {
    return { over: null, reason: 'innings_completed' };
  }
  const activeOverStarted = activeCycleInningsBalls.some((b) => b.over === completedOvers);
  const targetOver = activeOverStarted ? completedOvers + 1 : completedOvers;
  if (maxOvers !== null && targetOver >= maxOvers) {
    return { over: null, reason: 'final_over_in_progress' };
  }
  return { over: targetOver, reason: null };
};

function StatusBadge({ status }) {
  if (status === 'open') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-pitch bg-pitch-soft px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-pitch-text">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-pitch" />
        Open
      </span>
    );
  }
  if (status === 'submitted') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-border bg-gold-soft px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-gold">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-gold" />
        Submitted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-ink-secondary">
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink-muted" />
      Locked
    </span>
  );
}

function PredictionPanel({
  match,
  scoreboard,
  activeCycleInningsBalls,
  isAuthenticated,
  currentOpportunity,
  isLoading,
  error,
  isSubmitting,
  submitError,
  submitSuccess,
  onSubmit,
  onRetry,
  onClearFeedback,
}) {
  const [selectedBucket, setSelectedBucket] = useState('');

  const oppKey = currentOpportunity
    ? `${currentOpportunity.cycle}:${currentOpportunity.innings}:${currentOpportunity.over}`
    : '';

  useEffect(() => {
    setSelectedBucket('');
    if (onClearFeedback) onClearFeedback();
  }, [oppKey, onClearFeedback]);

  const currentCycle = isAuthenticated
    ? (currentOpportunity?.cycle ?? scoreboard?.cycle ?? match?.cycle ?? 1)
    : (scoreboard?.cycle ?? match?.cycle ?? 1);
  const currentInnings = isAuthenticated
    ? (currentOpportunity?.innings ?? scoreboard?.currentInnings ?? match?.currentInnings ?? 1)
    : (scoreboard?.currentInnings ?? match?.currentInnings ?? 1);

  const guestInfo = getGuestDisplayOver(match, scoreboard, activeCycleInningsBalls || []);
  const targetOver = isAuthenticated ? currentOpportunity?.over : guestInfo.over;
  const status = isAuthenticated
    ? (currentOpportunity?.status ?? 'locked')
    : (guestInfo.over !== null ? 'open' : 'locked');
  const reason = isAuthenticated ? currentOpportunity?.reason : guestInfo.reason;
  const existingPrediction = isAuthenticated ? currentOpportunity?.existingPrediction : null;

  const isOpenForUser = isAuthenticated && Boolean(currentOpportunity?.isOpen) && status === 'open';

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isOpenForUser || !selectedBucket || targetOver === null) return;
    await onSubmit({
      innings: currentInnings,
      over: targetOver,
      bucket: selectedBucket,
    });
  };

  return (
    <section
      aria-labelledby="prediction-panel-heading"
      className="scoreboard-card overflow-hidden rounded-3xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-muted px-6 py-4 sm:px-7">
        <div>
          <h2
            id="prediction-panel-heading"
            className="font-display text-2xl font-extrabold text-ink"
          >
            Over Prediction
          </h2>
          <p className="text-sm font-medium text-ink-muted">
            Predict total runs (including extras) before the over begins
          </p>
        </div>
        {!isLoading && !error && <StatusBadge status={status} />}
      </div>

      <div className="space-y-5 p-6 sm:p-7">
        {/* Target Over Context */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-muted px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5 text-sm font-bold text-ink">
            <span className="rounded-lg border border-line-strong bg-surface px-2.5 py-1 text-ink">
              Innings {currentInnings}
            </span>
            {currentCycle > 1 && (
              <span className="rounded-lg border border-gold-border bg-gold-soft px-2.5 py-1 text-gold">
                Cycle {currentCycle}
              </span>
            )}
            <span className="text-ink-secondary">
              {targetOver !== null ? `Upcoming Over ${targetOver + 1}` : 'No over open right now'}
            </span>
          </div>

          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            10 Exact &middot; 3 Adjacent &middot; 0 Miss
          </p>
        </div>

        {/* Loading State (Auth) */}
        {isAuthenticated && isLoading && (
          <div className="rounded-2xl border border-line bg-surface-muted px-5 py-8 text-center">
            <p className="text-base font-bold text-ink">Checking prediction window...</p>
            <p className="mt-1 text-sm text-ink-muted">
              Confirming live over status with the server.
            </p>
          </div>
        )}

        {/* Load Error State (Auth) */}
        {isAuthenticated && !isLoading && error && (
          <div className="space-y-4 rounded-2xl border-2 border-ball bg-ball-soft p-5">
            <p role="alert" className="text-base font-semibold text-ball">
              {error}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border-2 border-ball bg-surface px-5 text-sm font-bold text-ball transition hover:bg-ball-soft"
            >
              Retry
            </button>
          </div>
        )}

        {/* Authenticated Content */}
        {isAuthenticated && !isLoading && !error && (
          <>
            {submitSuccess && (
              <div
                role="status"
                className="rounded-2xl border-2 border-pitch bg-pitch-soft px-4 py-3 text-base font-semibold text-pitch-text"
              >
                {submitSuccess}
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-ball bg-ball-soft px-4 py-3 text-base font-semibold text-ball"
              >
                {submitError}
              </div>
            )}

            {status === 'submitted' && existingPrediction ? (
              <div className="space-y-3 rounded-2xl border-2 border-gold-border bg-gold-soft/65 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-extrabold uppercase tracking-wider text-gold">
                    Your Prediction Is Locked In
                  </p>
                  <span className="rounded-lg border border-gold-border bg-surface px-3 py-1 font-score text-xl font-extrabold text-ink">
                    {formatBucketLabel(existingPrediction.predictedBucket)} runs
                  </span>
                </div>
                <p className="text-base text-ink-secondary">
                  Submitted for Innings {existingPrediction.innings}, Over{' '}
                  {existingPrediction.over + 1}. Predictions cannot be modified after submission.
                  Points will be scored automatically once this over finishes.
                </p>
              </div>
            ) : status === 'locked' || targetOver === null ? (
              <div className="rounded-2xl border border-line bg-surface-muted p-5 text-center">
                <p className="text-base font-bold text-ink">Predictions Currently Locked</p>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  {LOCK_REASON_MESSAGES[reason] ||
                    'Predictions for this over are closed. Watch for the next upcoming over.'}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <fieldset className="space-y-3">
                  <legend className="text-sm font-bold text-ink-secondary">
                    Choose runs scored in Over {targetOver + 1}
                  </legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {BUCKETS.map((bucket) => {
                      const isSelected = selectedBucket === bucket.value;
                      return (
                        <button
                          key={bucket.value}
                          type="button"
                          onClick={() => setSelectedBucket(bucket.value)}
                          aria-pressed={isSelected}
                          disabled={isSubmitting}
                          className={`flex min-h-[88px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 px-4 py-3 text-center transition disabled:cursor-not-allowed disabled:opacity-60 ${
                            isSelected
                              ? 'border-pitch bg-pitch-soft text-pitch-text shadow-sm'
                              : 'border-line-strong bg-surface text-ink hover:border-pitch hover:bg-pitch-soft/35'
                          }`}
                        >
                          <span className="score-num text-3xl font-extrabold leading-none">
                            {bucket.label}
                          </span>
                          <span className="mt-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
                            {bucket.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <button
                  type="submit"
                  disabled={!selectedBucket || isSubmitting}
                  className="inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center rounded-xl bg-pitch px-6 text-base font-extrabold text-pitch-ink transition hover:bg-pitch-hover disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isSubmitting
                    ? 'Submitting Prediction...'
                    : selectedBucket
                      ? `Lock In ${formatBucketLabel(selectedBucket)} Runs for Over ${targetOver + 1}`
                      : 'Select a Run Range Above'}
                </button>
              </form>
            )}
          </>
        )}

        {/* Guest View (Read-only preview + Login/Signup prompt) */}
        {!isAuthenticated && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 opacity-75 sm:grid-cols-3" aria-hidden="true">
              {BUCKETS.map((bucket) => (
                <div
                  key={bucket.value}
                  className="flex min-h-[76px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line-strong bg-surface-muted px-4 py-3 text-center"
                >
                  <span className="score-num text-3xl font-extrabold leading-none text-ink">
                    {bucket.label}
                  </span>
                  <span className="mt-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
                    {bucket.hint}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-pitch/40 bg-pitch-soft/50 p-5 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <p className="text-base font-extrabold text-ink">
                  Log in to submit your prediction
                </p>
                <p className="text-sm text-ink-secondary">
                  Score 10 points for an exact over call and climb the match leaderboard.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2.5">
                <Link
                  to="/login"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-pitch px-5 text-sm font-bold text-pitch-ink transition hover:bg-pitch-hover"
                >
                  Log In
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-line-strong bg-surface px-5 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
                >
                  Sign Up
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default PredictionPanel;
