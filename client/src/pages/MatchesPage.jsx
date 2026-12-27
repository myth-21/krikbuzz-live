import { useCallback, useEffect, useState } from 'react';
import { fetchMatches } from '../services/matchService.js';
import MatchCard from '../components/match/MatchCard.jsx';

const STATUS_SORT_ORDER = {
  live: 0,
  upcoming: 1,
  completed: 2,
};

function MatchesPage() {
  const [matches, setMatches] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMatches = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const data = await fetchMatches();
      const sorted = [...data].sort(
        (a, b) => (STATUS_SORT_ORDER[a.status] ?? 9) - (STATUS_SORT_ORDER[b.status] ?? 9)
      );
      setMatches(sorted);
    } catch (err) {
      setError(err.message || 'Unable to load matches from the server.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const liveCount = matches.filter((m) => m.status === 'live').length;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm font-bold uppercase tracking-widest text-pitch-text">
            Broadcast Match Centre
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Live Matches
          </h1>
          <p className="text-base text-ink-secondary">
            Real-time fixtures fetched directly from the Krikbuzz Live backend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isLoading && !error && (
            <span className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-4 py-1.5 text-sm font-bold text-ink-secondary">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 rounded-full ${
                  liveCount > 0 ? 'bg-ball animate-pulse' : 'bg-ink-muted'
                }`}
              />
              <span>
                {liveCount} Live &middot; {matches.length} Total
              </span>
            </span>
          )}

          <button
            type="button"
            onClick={loadMatches}
            disabled={isLoading}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border-2 border-line-strong bg-surface px-4 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text disabled:opacity-60"
          >
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </header>

      {isLoading ? (
        <div className="scoreboard-card rounded-3xl px-6 py-16 text-center">
          <p className="text-lg font-bold text-ink">Loading matches...</p>
          <p className="mt-1 text-base text-ink-muted">
            Checking the server for live, upcoming, and completed fixtures.
          </p>
        </div>
      ) : error ? (
        <div className="scoreboard-card space-y-4 rounded-3xl p-8">
          <div
            role="alert"
            className="rounded-xl border-2 border-ball bg-ball-soft px-4 py-3 text-base font-semibold text-ball"
          >
            Error: {error}
          </div>
          <button
            type="button"
            onClick={loadMatches}
            className="inline-flex min-h-[48px] cursor-pointer items-center rounded-xl bg-pitch px-6 text-base font-bold text-pitch-ink transition hover:bg-pitch-hover"
          >
            Retry
          </button>
        </div>
      ) : matches.length === 0 ? (
        <div className="scoreboard-card rounded-3xl px-6 py-16 text-center">
          <h2 className="font-display text-2xl font-extrabold text-ink">
            No matches available right now
          </h2>
          <p className="mx-auto mt-2 max-w-md text-base text-ink-secondary">
            When fixtures are scheduled or live coverage begins, they will appear here
            automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {matches.map((match) => (
            <MatchCard key={match.matchId} match={match} />
          ))}
        </div>
      )}
    </div>
  );
}

export default MatchesPage;
