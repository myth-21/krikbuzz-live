import { Link } from 'react-router-dom';

const formatBucketLabel = (bucket) => (bucket === '0-5' ? '0–5' : bucket === '6-10' ? '6–10' : bucket);

function PredictionStatusPill({ status }) {
  if (status === 'scored') {
    return (
      <span className="inline-flex items-center rounded-full border border-pitch bg-pitch-soft px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-pitch-text">
        Scored
      </span>
    );
  }
  if (status === 'locked') {
    return (
      <span className="inline-flex items-center rounded-full border border-gold-border bg-gold-soft px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-gold">
        Locked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-line-strong bg-surface-muted px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-ink-secondary">
      Pending
    </span>
  );
}

function PredictionHistory({
  isAuthenticated,
  history,
  totalPoints,
  isLoading,
  error,
  onRetry,
}) {
  return (
    <section
      aria-labelledby="prediction-history-heading"
      className="scoreboard-card overflow-hidden rounded-3xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-muted px-6 py-4 sm:px-7">
        <div>
          <h2
            id="prediction-history-heading"
            className="font-display text-2xl font-extrabold text-ink"
          >
            Your Prediction History
          </h2>
          <p className="text-sm font-medium text-ink-muted">
            All predictions you have made for this match
          </p>
        </div>

        {isAuthenticated && (
          <div className="rounded-xl border border-line-strong bg-surface px-4 py-2 text-right">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Total Points
            </p>
            <p className="score-num text-2xl font-extrabold leading-none text-pitch-text">
              {totalPoints}
            </p>
          </div>
        )}
      </div>

      {!isAuthenticated ? (
        <div className="px-6 py-10 text-center sm:px-7">
          <p className="text-base font-bold text-ink">Sign in to track your predictions</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-secondary">
            Your submitted overs, actual run totals, and points earned will appear here.
          </p>
          <Link
            to="/login"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-line-strong bg-surface px-5 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
          >
            Log In
          </Link>
        </div>
      ) : isLoading ? (
        <div className="px-6 py-10 text-center sm:px-7">
          <p className="text-base font-bold text-ink">Loading your prediction history...</p>
        </div>
      ) : error ? (
        <div className="space-y-3 px-6 py-8 sm:px-7">
          <p role="alert" className="text-base font-semibold text-ball">
            {error}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[42px] cursor-pointer items-center rounded-xl border-2 border-line-strong bg-surface px-4 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
          >
            Retry
          </button>
        </div>
      ) : history.length === 0 ? (
        <div className="px-6 py-12 text-center sm:px-7">
          <p className="text-base font-bold text-ink">No predictions submitted yet</p>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Pick a run range for an upcoming over above to get started.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                  <th scope="col" className="px-6 py-3.5">Cycle / Innings</th>
                  <th scope="col" className="px-4 py-3.5">Over</th>
                  <th scope="col" className="px-4 py-3.5">Prediction</th>
                  <th scope="col" className="px-4 py-3.5">Actual Runs</th>
                  <th scope="col" className="px-4 py-3.5">Points</th>
                  <th scope="col" className="px-6 py-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {history.map((item) => (
                  <tr key={item.id} className="transition hover:bg-surface-muted/45">
                    <td className="px-6 py-3.5 text-sm font-semibold text-ink-secondary">
                      Cycle {item.cycle ?? 1} &middot; Inn {item.innings}
                    </td>
                    <td className="px-4 py-3.5 font-score text-lg font-extrabold text-ink">
                      Over {item.over + 1}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-lg border border-line-strong bg-surface-muted px-2.5 py-1 font-score text-base font-extrabold text-ink">
                        {formatBucketLabel(item.predictedBucket)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-score text-lg font-extrabold text-ink">
                      {item.actualRuns !== null && item.actualRuns !== undefined
                        ? item.actualRuns
                        : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      {item.status === 'scored' && item.points !== null ? (
                        <span
                          className={`font-score text-lg font-extrabold ${
                            item.points >= 10
                              ? 'text-pitch-text'
                              : item.points > 0
                                ? 'text-gold'
                                : 'text-ink-muted'
                          }`}
                        >
                          +{item.points}
                        </span>
                      ) : (
                        <span className="text-sm font-semibold text-ink-muted">—</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <PredictionStatusPill status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout */}
          <ul className="divide-y divide-line sm:hidden">
            {history.map((item) => (
              <li key={item.id} className="space-y-2.5 px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-score text-xl font-extrabold text-ink">
                      Over {item.over + 1}
                    </p>
                    <p className="text-xs font-semibold text-ink-muted">
                      Cycle {item.cycle ?? 1} &middot; Innings {item.innings}
                    </p>
                  </div>
                  <PredictionStatusPill status={item.status} />
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-surface-muted px-3 py-2 text-center">
                  <div>
                    <p className="text-[11px] font-bold uppercase text-ink-muted">Pick</p>
                    <p className="font-score text-lg font-extrabold text-ink">
                      {formatBucketLabel(item.predictedBucket)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase text-ink-muted">Actual</p>
                    <p className="font-score text-lg font-extrabold text-ink">
                      {item.actualRuns !== null && item.actualRuns !== undefined
                        ? item.actualRuns
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase text-ink-muted">Points</p>
                    <p
                      className={`font-score text-lg font-extrabold ${
                        item.status === 'scored' && item.points >= 10
                          ? 'text-pitch-text'
                          : item.status === 'scored' && item.points > 0
                            ? 'text-gold'
                            : 'text-ink-muted'
                      }`}
                    >
                      {item.status === 'scored' && item.points !== null
                        ? `+${item.points}`
                        : '—'}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export default PredictionHistory;
