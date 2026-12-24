const STATUS_STYLES = {
  checking: {
    wrapper: 'border-slate-600/60 bg-slate-800/70 text-slate-300',
    dot: 'bg-slate-400 animate-pulse',
    label: 'Checking API',
  },
  online: {
    wrapper: 'border-pitch-500/40 bg-pitch-500/15 text-pitch-400',
    dot: 'bg-pitch-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]',
    label: 'API Online',
  },
  offline: {
    wrapper: 'border-scoreboard-amber/40 bg-scoreboard-amber/15 text-scoreboard-amber',
    dot: 'bg-scoreboard-amber',
    label: 'API Offline',
  },
};

function StatusBadge({ status = 'checking', compact = false }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.checking;

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${style.wrapper}`}
    >
      <span className={`h-2 w-2 rounded-full ${style.dot}`} />
      <span>{compact ? style.label : `Backend Status: ${style.label}`}</span>
    </span>
  );
}

export default StatusBadge;
