const CONNECTION_CONFIG = {
  connecting: {
    label: 'Connecting...',
    classes: 'border-line-strong bg-surface-muted text-ink-secondary',
    dot: 'bg-ink-muted animate-pulse',
  },
  live: {
    label: 'Live Stream Connected',
    classes: 'border-pitch bg-pitch-soft text-pitch-text',
    dot: 'bg-pitch',
  },
  reconnecting: {
    label: 'Reconnecting...',
    classes: 'border-gold-border bg-gold-soft text-gold',
    dot: 'bg-gold animate-pulse',
  },
  error: {
    label: 'Connection Lost',
    classes: 'border-ball bg-ball-soft text-ball',
    dot: 'bg-ball',
  },
  completed: {
    label: 'Match Completed',
    classes: 'border-line-strong bg-surface-muted text-ink-secondary',
    dot: 'bg-ink-muted',
  },
};

function ConnectionStatusPill({ state = 'connecting', reconnectAttempt = 0, onReconnect }) {
  const cfg = CONNECTION_CONFIG[state] || CONNECTION_CONFIG.connecting;
  const showRetry = state === 'error' || state === 'reconnecting';

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-sm font-bold ${cfg.classes}`}
      >
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${cfg.dot}`} />
        <span>
          {cfg.label}
          {state === 'reconnecting' && reconnectAttempt > 0 ? ` (try ${reconnectAttempt})` : ''}
        </span>
      </span>

      {showRetry && onReconnect && (
        <button
          type="button"
          onClick={onReconnect}
          className="inline-flex min-h-[38px] cursor-pointer items-center rounded-xl border-2 border-line-strong bg-surface px-3.5 text-sm font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
        >
          Reconnect Now
        </button>
      )}
    </div>
  );
}

export default ConnectionStatusPill;
