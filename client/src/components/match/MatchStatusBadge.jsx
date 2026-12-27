const STATUS_CONFIG = {
  live: {
    label: 'LIVE',
    classes: 'border-ball bg-ball-soft text-ball',
    dotClass: 'bg-ball animate-pulse',
  },
  upcoming: {
    label: 'UPCOMING',
    classes: 'border-gold-border bg-gold-soft text-gold',
    dotClass: 'bg-gold',
  },
  completed: {
    label: 'COMPLETED',
    classes: 'border-line-strong bg-surface-muted text-ink-secondary',
    dotClass: 'bg-ink-muted',
  },
};

function MatchStatusBadge({ status = 'upcoming' }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.upcoming;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 rounded-full border-2 px-3 py-1 text-xs font-extrabold tracking-wider ${cfg.classes}`}
    >
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
      <span>{cfg.label}</span>
    </span>
  );
}

export default MatchStatusBadge;
