function RankBadge({ rank }) {
  if (rank === 1) {
    return (
      <span
        aria-label="Rank 1"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-gold-border bg-gold-soft font-score text-lg font-extrabold text-gold"
      >
        1
      </span>
    );
  }
  if (rank === 2 || rank === 3) {
    return (
      <span
        aria-label={`Rank ${rank}`}
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line-strong bg-surface font-score text-lg font-extrabold text-ink"
      >
        {rank}
      </span>
    );
  }
  return (
    <span
      aria-label={`Rank ${rank}`}
      className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-surface-muted font-score text-base font-bold text-ink-secondary"
    >
      {rank}
    </span>
  );
}

function MatchLeaderboard({
  leaderboard,
  currentUserId,
  isLoading,
  error,
  onRetry,
}) {
  return (
    <section
      aria-labelledby="match-leaderboard-heading"
      className="scoreboard-card overflow-hidden rounded-3xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-muted px-6 py-4 sm:px-7">
        <div>
          <h2
            id="match-leaderboard-heading"
            className="font-display text-2xl font-extrabold text-ink"
          >
            Match Leaderboard
          </h2>
          <p className="text-sm font-medium text-ink-muted">
            Scored points across all cycles for this match
          </p>
        </div>
        <span className="rounded-lg border border-line bg-surface px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink-secondary">
          {leaderboard.length} {leaderboard.length === 1 ? 'Player' : 'Players'}
        </span>
      </div>

      {isLoading ? (
        <div className="px-6 py-12 text-center sm:px-7">
          <p className="text-base font-bold text-ink">Loading leaderboard...</p>
          <p className="mt-1 text-sm text-ink-muted">
            Aggregating scored prediction points from the server.
          </p>
        </div>
      ) : error ? (
        <div className="space-y-4 px-6 py-8 sm:px-7">
          <div
            role="alert"
            className="rounded-xl border-2 border-ball bg-ball-soft px-4 py-3 text-base font-semibold text-ball"
          >
            {error}
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border-2 border-line-strong bg-surface px-5 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
          >
            Retry
          </button>
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="px-6 py-12 text-center sm:px-7">
          <p className="text-base font-bold text-ink">No scored predictions yet</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-secondary">
            Rankings appear automatically once the first predicted over is completed and scored.
          </p>
        </div>
      ) : (
        <ol className="divide-y divide-line">
          {leaderboard.map((entry) => {
            const isCurrentUser =
              Boolean(currentUserId) && String(entry.userId) === String(currentUserId);
            return (
              <li
                key={entry.userId}
                aria-current={isCurrentUser ? 'true' : undefined}
                className={`flex items-center justify-between gap-4 px-5 py-4 transition sm:px-7 ${
                  isCurrentUser
                    ? 'border-l-4 border-l-pitch bg-pitch-soft/65'
                    : 'hover:bg-surface-muted/45'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <RankBadge rank={entry.rank} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-base font-extrabold text-ink">
                        {entry.name}
                      </p>
                      {isCurrentUser && (
                        <span className="rounded-full border border-pitch bg-surface px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-pitch-text">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-ink-muted">
                      {entry.predictionsCount} scored{' '}
                      {entry.predictionsCount === 1 ? 'prediction' : 'predictions'}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <p className="score-num text-3xl font-extrabold leading-none text-ink">
                    {entry.totalPoints}
                  </p>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    pts
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export default MatchLeaderboard;
