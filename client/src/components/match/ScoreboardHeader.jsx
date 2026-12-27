import MatchStatusBadge from './MatchStatusBadge.jsx';

const formatBallBadge = (ball) => {
  if (ball.isWicket) return { text: 'W', cls: 'border-ball bg-ball-soft text-ball' };
  if (ball.extraType === 'wide') return { text: `${ball.extras}wd`, cls: 'border-gold-border bg-gold-soft text-gold' };
  if (ball.extraType === 'no-ball') return { text: `${ball.runs}nb`, cls: 'border-gold-border bg-gold-soft text-gold' };
  if (ball.extraType === 'bye') return { text: `${ball.extras}b`, cls: 'border-line-strong bg-surface text-ink-secondary' };
  if (ball.extraType === 'leg-bye') return { text: `${ball.extras}lb`, cls: 'border-line-strong bg-surface text-ink-secondary' };
  if (ball.batterRuns === 4) return { text: '4', cls: 'border-pitch bg-pitch-soft text-pitch-text' };
  if (ball.batterRuns === 6) return { text: '6', cls: 'border-gold-border bg-gold-soft text-gold' };
  return { text: String(ball.runs), cls: 'border-line-strong bg-surface text-ink' };
};

function ScoreboardHeader({ match, scoreboard, activeCycleBalls }) {
  const isLive = match.status === 'live';
  const currentInnings = scoreboard?.currentInnings ?? match.currentInnings ?? 1;
  const currentCycle = scoreboard?.cycle ?? match.cycle ?? 1;
  const battingTeam = currentInnings % 2 === 1 ? match.teamA : match.teamB;
  const bowlingTeam = currentInnings % 2 === 1 ? match.teamB : match.teamA;

  const extras = scoreboard?.extras || {
    total: 0,
    wide: 0,
    noBall: 0,
    bye: 0,
    legBye: 0,
    penalty: 0,
  };

  // Current over deliveries from the active cycle & innings
  const latestBall =
    activeCycleBalls.length > 0 ? activeCycleBalls[activeCycleBalls.length - 1] : null;
  const activeOverNumber = latestBall ? latestBall.over : 0;
  const currentOverBalls = latestBall
    ? activeCycleBalls.filter((b) => b.over === activeOverNumber)
    : [];

  return (
    <section
      aria-label="Live Match Scoreboard"
      className="scoreboard-card relative overflow-hidden rounded-3xl"
    >
      <div
        aria-hidden="true"
        className={`h-1.5 w-full ${
          isLive
            ? 'bg-gradient-to-r from-pitch via-gold to-pitch'
            : 'bg-line-strong opacity-60'
        }`}
      />

      {/* Top Metadata Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-muted px-6 py-4 sm:px-8">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-line-strong bg-surface px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-ink">
              {match.format}
            </span>
            <span className="text-sm font-bold text-ink-secondary">
              Innings {currentInnings}
            </span>
            {currentCycle > 1 && (
              <span className="rounded-md border border-gold-border bg-gold-soft px-2.5 py-0.5 text-xs font-bold text-gold">
                Cycle {currentCycle}
              </span>
            )}
          </div>
          <h1 className="font-display text-2xl font-extrabold leading-tight text-ink sm:text-3xl">
            {match.title}
          </h1>
          <p className="text-sm font-medium text-ink-muted">{match.venue}</p>
        </div>

        <MatchStatusBadge status={match.status} />
      </div>

      {/* Main Broadcast Score Grid */}
      <div className="grid gap-6 border-b border-line px-6 py-7 sm:px-8 lg:grid-cols-12 lg:items-stretch">
        {/* Teams & Primary Score */}
        <div className="flex flex-col justify-center gap-3 lg:col-span-5">
          <div className="flex items-center justify-between gap-4 rounded-2xl border-2 border-pitch bg-pitch-soft/55 px-5 py-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-pitch bg-surface font-score text-xl font-extrabold text-pitch-text">
                {battingTeam?.shortCode}
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-extrabold text-ink">{battingTeam?.name}</p>
                <p className="text-sm font-bold text-pitch-text">
                  {isLive ? 'Batting' : `Innings ${currentInnings}`}
                </p>
              </div>
            </div>
            <p className="score-num shrink-0 text-5xl font-extrabold leading-none text-ink sm:text-6xl">
              {scoreboard?.totalRuns ?? 0}/{scoreboard?.wickets ?? 0}
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-muted px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface font-score text-xl font-extrabold text-ink-secondary">
                {bowlingTeam?.shortCode}
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-bold text-ink">{bowlingTeam?.name}</p>
                <p className="text-sm font-medium text-ink-muted">
                  {isLive ? 'Bowling' : 'Opposition'}
                </p>
              </div>
            </div>
            <span className="rounded-lg border border-line bg-surface px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
              {bowlingTeam?.shortCode}
            </span>
          </div>
        </div>

        {/* Overs, CRR, Extras */}
        <div className="grid grid-cols-3 gap-3 lg:col-span-4">
          <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-line bg-surface-muted px-3 py-5 text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-ink-muted">Overs</p>
            <p className="score-num mt-1.5 text-4xl font-extrabold leading-none text-ink">
              {scoreboard?.overs ?? '0.0'}
            </p>
            <p className="mt-1.5 text-xs font-semibold text-ink-muted">
              {scoreboard?.legalBalls ?? 0} legal balls
            </p>
          </div>

          <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-line bg-surface-muted px-3 py-5 text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-ink-muted">CRR</p>
            <p className="score-num mt-1.5 text-4xl font-extrabold leading-none text-ink">
              {Number(scoreboard?.runRate ?? 0).toFixed(2)}
            </p>
            <p className="mt-1.5 text-xs font-semibold text-ink-muted">Run Rate</p>
          </div>

          <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-line bg-surface-muted px-3 py-5 text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-ink-muted">Extras</p>
            <p className="score-num mt-1.5 text-4xl font-extrabold leading-none text-ink">
              {extras.total ?? 0}
            </p>
            <p className="mt-1.5 text-xs font-semibold text-ink-muted">
              Total extras
            </p>
          </div>
        </div>

        {/* Latest Crease Pair & Extras Breakdown */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface-muted p-5 lg:col-span-3">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-pitch-text">
              Latest Batter
            </p>
            <p className="truncate text-base font-extrabold text-ink">
              {latestBall ? latestBall.batter : 'Awaiting first ball'}
            </p>
          </div>
          <div className="space-y-1 border-t border-line pt-3">
            <p className="text-xs font-bold uppercase tracking-wider text-gold">
              Latest Bowler
            </p>
            <p className="truncate text-base font-extrabold text-ink">
              {latestBall ? latestBall.bowler : 'Awaiting first ball'}
            </p>
          </div>
          <div className="border-t border-line pt-3 text-xs font-semibold text-ink-secondary">
            WD {extras.wide} &middot; NB {extras.noBall} &middot; B {extras.bye} &middot; LB {extras.legBye}
            {extras.penalty > 0 ? ` · P ${extras.penalty}` : ''}
          </div>
        </div>
      </div>

      {/* This Over Ball Tracker */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-surface px-6 py-4 sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-bold uppercase tracking-wider text-ink-muted">
            {latestBall ? `Over ${activeOverNumber + 1}` : 'This Over'}
          </span>
          {currentOverBalls.length === 0 ? (
            <span className="text-sm font-medium text-ink-muted">
              No deliveries bowled yet in this cycle.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {currentOverBalls.map((ball) => {
                const badge = formatBallBadge(ball);
                return (
                  <span
                    key={ball.seq}
                    title={`#${ball.seq}: ${ball.commentary}`}
                    className={`inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-full border-2 px-2 font-score text-sm font-extrabold ${badge.cls}`}
                  >
                    {badge.text}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <p className="text-sm font-semibold text-ink-muted">
          {scoreboard?.totalDeliveries ?? 0} deliveries in current innings
        </p>
      </div>
    </section>
  );
}

export default ScoreboardHeader;
