const getOutcomeMeta = (ball) => {
  if (ball.isWicket) {
    return {
      short: 'W',
      label: `WICKET (${ball.wicketType || 'out'})`,
      badgeClass: 'border-ball bg-ball-soft text-ball',
      rowClass: 'border-ball/60 bg-ball-soft/25',
    };
  }
  if (ball.extraType === 'wide') {
    return {
      short: `${ball.extras}WD`,
      label: 'WIDE',
      badgeClass: 'border-gold-border bg-gold-soft text-gold',
      rowClass: 'border-gold-border/60 bg-gold-soft/25',
    };
  }
  if (ball.extraType === 'no-ball') {
    return {
      short: `${ball.runs}NB`,
      label: ball.batterRuns > 0 ? `NO-BALL + ${ball.batterRuns}` : 'NO-BALL',
      badgeClass: 'border-gold-border bg-gold-soft text-gold',
      rowClass: 'border-gold-border/60 bg-gold-soft/25',
    };
  }
  if (ball.extraType === 'bye') {
    return {
      short: `${ball.extras}B`,
      label: 'BYE',
      badgeClass: 'border-line-strong bg-surface-muted text-ink',
      rowClass: 'border-line bg-surface',
    };
  }
  if (ball.extraType === 'leg-bye') {
    return {
      short: `${ball.extras}LB`,
      label: 'LEG-BYE',
      badgeClass: 'border-line-strong bg-surface-muted text-ink',
      rowClass: 'border-line bg-surface',
    };
  }
  if (ball.batterRuns === 6) {
    return {
      short: '6',
      label: 'SIX',
      badgeClass: 'border-gold-border bg-gold-soft text-gold',
      rowClass: 'border-gold-border/80 bg-gold-soft/30',
    };
  }
  if (ball.batterRuns === 4) {
    return {
      short: '4',
      label: 'FOUR',
      badgeClass: 'border-pitch bg-pitch-soft text-pitch-text',
      rowClass: 'border-pitch/70 bg-pitch-soft/30',
    };
  }
  return {
    short: String(ball.runs),
    label: ball.runs === 0 ? 'DOT BALL' : `${ball.runs} RUN${ball.runs === 1 ? '' : 'S'}`,
    badgeClass: 'border-line-strong bg-surface-muted text-ink',
    rowClass: 'border-line bg-surface',
  };
};

function BallCommentaryItem({ ball, isLatest = false, isFresh = false, showCycle = false }) {
  const outcome = getOutcomeMeta(ball);

  return (
    <li
      className={`rounded-2xl border p-4 transition sm:p-5 ${outcome.rowClass} ${
        isLatest ? 'ring-2 ring-pitch/50' : ''
      } ${isFresh ? 'ball-arrive' : ''}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
        {/* Outcome Badge & Over */}
        <div className="flex shrink-0 items-center gap-3 sm:w-28 sm:flex-col sm:items-start sm:gap-1.5">
          <span
            className={`inline-flex h-11 min-w-[3.25rem] items-center justify-center rounded-xl border-2 px-2.5 font-score text-xl font-extrabold tracking-wide ${outcome.badgeClass}`}
          >
            {outcome.short}
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink-secondary">
            <span className="score-num text-base font-extrabold text-ink">
              {ball.over}.{ball.ballInOver}
            </span>
            <span className="text-xs font-semibold text-ink-muted">#{ball.seq}</span>
          </div>
        </div>

        {/* Details & Commentary */}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide ${outcome.badgeClass}`}
            >
              {outcome.label}
            </span>
            <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">
              Inn {ball.innings}
            </span>
            {showCycle && (
              <span className="rounded-md border border-line-strong bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-secondary">
                Cycle {ball.cycle ?? 1}
              </span>
            )}
            {isLatest && (
              <span className="rounded-md bg-pitch px-2 py-0.5 text-xs font-bold uppercase text-pitch-ink">
                Latest
              </span>
            )}
          </div>

          <p className="text-base font-medium leading-relaxed text-ink">
            {ball.commentary || `${ball.bowler} to ${ball.batter}, ${ball.runs} run(s).`}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-secondary">
            <span>
              Batter: <strong className="text-ink">{ball.batter}</strong>
            </span>
            <span>
              Bowler: <strong className="text-ink">{ball.bowler}</strong>
            </span>
            <span>
              Runs: <strong className="text-ink">{ball.runs}</strong>
              {ball.extras > 0 && (
                <span className="text-ink-muted">
                  {' '}
                  (Bat {ball.batterRuns}, Extras {ball.extras} {ball.extraType})
                </span>
              )}
            </span>
            {ball.isWicket && ball.dismissedBatter && (
              <span className="font-semibold text-ball">
                Out: {ball.dismissedBatter}
              </span>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

export default BallCommentaryItem;
