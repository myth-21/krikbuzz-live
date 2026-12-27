import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { fetchAccountDetails } from '../services/userService.js';
import AccountOverview from '../components/account/AccountOverview.jsx';
import ProfileSettings from '../components/account/ProfileSettings.jsx';
import SecuritySettings from '../components/account/SecuritySettings.jsx';
import AppearanceSettings from '../components/account/AppearanceSettings.jsx';

const SECTIONS = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Profile summary & role',
    icon: (
      <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="2.5" y="2.5" width="6.5" height="6.5" rx="1.5" />
        <rect x="11" y="2.5" width="6.5" height="6.5" rx="1.5" />
        <rect x="2.5" y="11" width="6.5" height="6.5" rx="1.5" />
        <rect x="11" y="11" width="6.5" height="6.5" rx="1.5" />
      </svg>
    ),
  },
  {
    id: 'profile',
    label: 'Profile',
    description: 'Display name & email',
    icon: (
      <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="10" cy="6.5" r="3.2" />
        <path d="M3.5 16.8c.7-3 3.3-4.8 6.5-4.8s5.8 1.8 6.5 4.8" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'security',
    label: 'Security',
    description: 'Update password',
    icon: (
      <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="4" y="8.5" width="12" height="8.5" rx="2" />
        <path d="M6.8 8.5V6.2a3.2 3.2 0 1 1 6.4 0v2.3" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'appearance',
    label: 'Appearance',
    description: 'Light, dark or system',
    icon: (
      <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="10" cy="10" r="3.2" />
        <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" strokeLinecap="round" />
      </svg>
    ),
  },
];

function AccountPage() {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState('overview');
  const [accountUser, setAccountUser] = useState(user);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let isMounted = true;

    const loadAccount = async () => {
      setIsLoading(true);
      setLoadError('');

      try {
        const data = await fetchAccountDetails();
        if (isMounted && data?.user) {
          setAccountUser(data.user);
          updateUser(data.user);
        }
      } catch (error) {
        if (!isMounted) return;
        if (error.status === 401) {
          logout();
          navigate('/login', { replace: true });
          return;
        }
        setLoadError(error.message || 'Unable to load account details right now.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadAccount();

    return () => {
      isMounted = false;
    };
  }, [logout, navigate, updateUser, reloadTick]);

  const handleProfileUpdated = (updatedUser) => {
    setAccountUser(updatedUser);
    updateUser(updatedUser);
  };

  const currentUser = accountUser || user;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <header className="space-y-1 border-b border-line pb-6">
        <p className="text-sm font-bold uppercase tracking-widest text-pitch-text">
          Member Settings
        </p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Account &amp; Settings
        </h1>
        <p className="text-base text-ink-secondary">
          Manage your Krikbuzz Live profile, password security, and visual theme.
        </p>
      </header>

      {/* Main Responsive Settings Layout */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* Sidebar Navigation on Desktop / Responsive Tabs on Mobile */}
        <aside className="lg:col-span-3">
          <nav
            aria-label="Account settings sections"
            className="scoreboard-card rounded-2xl p-2 sm:p-3"
          >
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-1">
              {SECTIONS.map((section) => {
                const isActive = activeSection === section.id;
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      onClick={() => setActiveSection(section.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                        isActive
                          ? 'bg-pitch text-pitch-ink shadow-sm'
                          : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                      }`}
                    >
                      {section.icon}
                      <span className="min-w-0">
                        <span className="block truncate text-base font-bold leading-tight">
                          {section.label}
                        </span>
                        <span
                          className={`hidden truncate text-xs font-medium lg:block ${
                            isActive ? 'text-pitch-ink/90' : 'text-ink-muted'
                          }`}
                        >
                          {section.description}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        {/* Active Settings Content Panel */}
        <section
          aria-live="polite"
          className="scoreboard-card relative overflow-hidden rounded-3xl p-6 sm:p-8 lg:col-span-9"
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-pitch via-gold to-pitch opacity-85"
          />

          {isLoading ? (
            <div className="space-y-4 py-10 text-center">
              <p className="text-lg font-bold text-ink">Loading your account details...</p>
              <p className="text-base text-ink-muted">Fetching the latest profile from the server.</p>
            </div>
          ) : loadError ? (
            <div className="space-y-4 py-6">
              <div
                role="alert"
                className="rounded-xl border-2 border-ball bg-ball-soft px-4 py-3 text-base font-semibold text-ball"
              >
                Error: {loadError}
              </div>
              <button
                type="button"
                onClick={() => setReloadTick((tick) => tick + 1)}
                className="inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl bg-pitch px-6 text-base font-bold text-pitch-ink transition hover:bg-pitch-hover"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {activeSection === 'overview' && (
                <AccountOverview user={currentUser} onNavigate={setActiveSection} />
              )}
              {activeSection === 'profile' && (
                <ProfileSettings user={currentUser} onProfileUpdated={handleProfileUpdated} />
              )}
              {activeSection === 'security' && <SecuritySettings />}
              {activeSection === 'appearance' && <AppearanceSettings />}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default AccountPage;
