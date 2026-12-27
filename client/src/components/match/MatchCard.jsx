import { Link } from 'react-router-dom';
import MatchStatusBadge from './MatchStatusBadge.jsx';

const formatStartTime = (isoDate) => {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
};

function MatchCard({ match }) {
  const isLive = match.status === 'live';
  const startLabel = formatStartTime(match.startTime);
  const battingTeamCode =
    match.currentInnings % 2 === 1 ? match.teamA?.shortCode : match.teamB?.shortCode;

  return (
    <article className="scoreboard-card relative flex h-full flex-col overflow-hidden rounded-3xl transition hover:border-pitch">
      <div
        aria-hidden="true"
        className={`h-1.5 w-full ${
          isLive
            ? 'bg-gradient-to-r from-pitch via-gold to-pitch'
            : 'bg-line-strong opacity-60'
        }`}
      />

      <div className="flex flex-1 flex-col p-6 sm:p-7">
        {/* Top metadata row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-line-strong bg-surface-muted px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-ink">
              {match.format}
            </span>
            {match.cycle > 1 && (
              <span className="rounded-lg border border-gold-border bg-gold-soft px-2.5 py-1 text-xs font-bold text-gold">
                Cycle {match.cycle}
              </span>
            )}
          </div>
          <MatchStatusBadge status={match.status} />
        </div>

        <h2 className="mt-4 font-display text-xl font-extrabold leading-snug text-ink sm:text-2xl">
          {match.title}
        </h2>

        {/* Teams display */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[match.teamA, match.teamB].map((team) => {
            const isBatting = isLive && team?.shortCode === battingTeamCode;
            return (
              <div
                key={team?.shortCode}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
                  isBatting
                    ? 'border-pitch bg-pitch-soft/60'
                    : 'border-line bg-surface-muted'
                }`}
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface font-score text-lg font-extrabold tracking-wide text-ink">
                  {team?.shortCode}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-ink">{team?.name}</p>
                  <p className="text-xs font-semibold text-ink-muted">
                    {isBatting ? 'Currently batting' : team?.shortCode}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Venue & Time */}
        <div className="mt-5 flex flex-col gap-1 border-t border-line pt-4 text-sm text-ink-secondary sm:flex-row sm:items-center sm:justify-between">
          <p className="font-semibold text-ink-secondary">{match.venue}</p>
          {startLabel && <p className="text-ink-muted">{startLabel}</p>}
        </div>

        <div className="mt-auto pt-5">
          <Link
            to={`/matches/${encodeURIComponent(match.matchId)}`}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-pitch px-6 text-base font-bold text-pitch-ink shadow-sm transition hover:bg-pitch-hover"
          >
            {isLive ? 'Open Live Match Centre' : 'View Match Centre'}
          </Link>
        </div>
      </div>
    </article>
  );
}

export default MatchCard;
