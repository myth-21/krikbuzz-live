import { Link, useNavigate } from 'react-router-dom';
import { APP_NAME, NAV_LINKS } from '../utils/constants.js';
import { useAuth } from '../hooks/useAuth.js';
import CricketBrandMark from './CricketBrandMark.jsx';

function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <Link to="/" className="group flex shrink-0 items-center gap-2.5 rounded-lg sm:gap-3">
            <CricketBrandMark />
            <div className="flex flex-col">
              <span className="font-display text-lg font-extrabold leading-tight tracking-tight text-ink sm:text-xl">
                {APP_NAME}
              </span>
              <span className="hidden text-xs font-semibold uppercase tracking-wider text-ink-muted sm:block">
                Cricket Match Centre
              </span>
            </div>
          </Link>

          {/* Primary Nav & Actions */}
          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-2.5 sm:gap-4">
            <ul className="hidden items-center gap-4 lg:flex">
              {NAV_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.to}
                    className="inline-flex min-h-[42px] items-center rounded-lg px-2.5 text-base font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-pitch-text"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/account"
                  className="inline-flex min-h-[42px] max-w-[175px] items-center truncate rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink transition hover:border-pitch hover:text-pitch-text sm:max-w-none sm:text-base"
                >
                  <span className="truncate">{user?.name}</span>
                  <span className="ml-2 hidden rounded-md bg-pitch-soft px-2 py-0.5 text-xs font-bold uppercase text-pitch-text sm:inline">
                    {user?.role}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex min-h-[42px] cursor-pointer items-center rounded-xl border border-line-strong bg-surface px-3.5 text-sm font-semibold text-ink-secondary transition hover:border-ball hover:bg-ball-soft hover:text-ball sm:text-base"
                >
                  Log Out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Link
                  to="/login"
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-line-strong bg-surface px-3 text-sm font-semibold text-ink transition hover:border-pitch hover:text-pitch-text sm:min-h-[42px] sm:px-4 sm:text-base"
                >
                  Log In
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex min-h-[40px] items-center rounded-xl bg-pitch px-3 text-sm font-bold text-pitch-ink shadow-sm transition hover:bg-pitch-hover sm:min-h-[42px] sm:px-4 sm:text-base"
                >
                  Sign Up
                </Link>
              </div>
            )}
          </nav>
        </div>

        {/* Mobile navigation row so links stay accessible below lg breakpoint */}
        <div className="mt-3 flex items-center gap-4 border-t border-line pt-3 lg:hidden">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              className="inline-flex min-h-[38px] items-center text-sm font-semibold text-ink-secondary hover:text-pitch-text"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </header>
  );
}

export default Navbar;
