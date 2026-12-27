const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const formatMemberDate = (isoDate) => {
  if (!isoDate) return 'Not available';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
};

function AccountOverview({ user, onNavigate }) {
  const isAdmin = user?.role === 'admin';
  const initials = getInitials(user?.name);
  const memberSince = formatMemberDate(user?.createdAt);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-5 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-gold-border bg-pitch font-display text-2xl font-extrabold text-pitch-ink shadow-sm"
          >
            {initials}
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="truncate font-display text-2xl font-extrabold text-ink sm:text-3xl">
              {user?.name}
            </h2>
            <p className="truncate text-base text-ink-secondary">{user?.email}</p>
          </div>
        </div>

        <span
          className={`inline-flex w-fit items-center gap-2 rounded-full border-2 px-4 py-1.5 text-sm font-bold uppercase tracking-wide ${
            isAdmin
              ? 'border-gold-border bg-gold-soft text-gold'
              : 'border-pitch bg-pitch-soft text-pitch-text'
          }`}
        >
          <span>Role: {user?.role}</span>
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface-muted p-5">
          <p className="text-sm font-bold uppercase tracking-wide text-ink-muted">Display Name</p>
          <p className="mt-1.5 text-lg font-bold text-ink">{user?.name}</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface-muted p-5">
          <p className="text-sm font-bold uppercase tracking-wide text-ink-muted">Email Address</p>
          <p className="mt-1.5 break-all text-lg font-bold text-ink">{user?.email}</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface-muted p-5">
          <p className="text-sm font-bold uppercase tracking-wide text-ink-muted">Account Role</p>
          <p className="mt-1.5 text-lg font-bold capitalize text-ink">{user?.role}</p>
          <p className="mt-1 text-sm text-ink-secondary">
            {isAdmin
              ? 'Full access to Krikbuzz Live administrative tools.'
              : 'Standard member account for match centre access.'}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface-muted p-5">
          <p className="text-sm font-bold uppercase tracking-wide text-ink-muted">Member Since</p>
          <p className="mt-1.5 text-lg font-bold text-ink">{memberSince}</p>
          <p className="mt-1 text-sm text-ink-secondary">Protected with JWT &amp; bcrypt security.</p>
        </div>
      </div>

      <div className="space-y-3 border-t border-line pt-6">
        <h3 className="text-sm font-bold uppercase tracking-wider text-ink-muted">
          Quick Settings
        </h3>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="inline-flex min-h-[46px] cursor-pointer items-center rounded-xl border-2 border-pitch bg-pitch-soft px-5 text-base font-bold text-pitch-text transition hover:bg-pitch hover:text-pitch-ink"
          >
            Edit Profile
          </button>
          <button
            type="button"
            onClick={() => onNavigate('security')}
            className="inline-flex min-h-[46px] cursor-pointer items-center rounded-xl border-2 border-line-strong bg-surface px-5 text-base font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
          >
            Change Password
          </button>
          <button
            type="button"
            onClick={() => onNavigate('appearance')}
            className="inline-flex min-h-[46px] cursor-pointer items-center rounded-xl border-2 border-line-strong bg-surface px-5 text-base font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
          >
            Appearance Theme
          </button>
        </div>
      </div>
    </div>
  );
}

export default AccountOverview;
