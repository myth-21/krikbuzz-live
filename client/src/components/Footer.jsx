import { Link } from 'react-router-dom';
import { APP_NAME } from '../utils/constants.js';
import { useAuth } from '../hooks/useAuth.js';
import CricketBrandMark from './CricketBrandMark.jsx';

function ComingSoonItem({ label }) {
  return (
    <li className="flex flex-wrap items-center gap-2 text-base font-medium text-ink-muted">
      <span>{label}</span>
      <span className="inline-flex items-center rounded-md border border-gold-border bg-gold-soft px-2 py-0.5 text-xs font-bold text-gold">
        Coming Soon
      </span>
    </li>
  );
}

function Footer() {
  const { isAuthenticated } = useAuth();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-line bg-surface">
      {/* Subtle cricket pitch accent rule */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-pitch via-gold to-pitch opacity-75"
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* Main footer columns */}
        <div className="grid gap-8 py-8 sm:grid-cols-2 lg:grid-cols-12 lg:gap-10">
          {/* Brand */}
          <div className="space-y-3 lg:col-span-4">
            <Link to="/" className="inline-flex items-center gap-3 rounded-lg">
              <CricketBrandMark />
              <div>
                <p className="font-display text-lg font-extrabold leading-tight text-ink">
                  {APP_NAME}
                </p>
                <p className="text-sm font-medium text-ink-muted">
                  Real-Time Cricket Match Centre with AI
                </p>
              </div>
            </Link>
            <p className="max-w-sm text-base leading-relaxed text-ink-secondary">
              Built for clear scores, calm readability, and fans of every generation.
            </p>
          </div>

          {/* Explore */}
          <nav aria-label="Explore" className="space-y-3 lg:col-span-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-pitch-text">
              Explore
            </h2>
            <ul className="space-y-2.5">
              <li>
                <Link
                  to="/"
                  className="inline-flex items-center rounded-md text-base font-medium text-ink-secondary transition hover:text-pitch-text hover:underline hover:underline-offset-4"
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  to="/matches"
                  className="inline-flex items-center rounded-md text-base font-medium text-ink-secondary transition hover:text-pitch-text hover:underline hover:underline-offset-4"
                >
                  Live Matches
                </Link>
              </li>
              <ComingSoonItem label="Predictions" />
            </ul>
          </nav>

          {/* Community */}
          <div className="space-y-3 lg:col-span-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-pitch-text">
              Community
            </h2>
            <ul className="space-y-2.5">
              <ComingSoonItem label="Fan Zone" />
              <ComingSoonItem label="Ask the Match AI" />
            </ul>
          </div>

          {/* Account */}
          <nav aria-label="Account" className="space-y-3 lg:col-span-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-pitch-text">
              Account
            </h2>
            <ul className="space-y-2.5">
              {isAuthenticated ? (
                <li>
                  <Link
                    to="/account"
                    className="inline-flex items-center rounded-md text-base font-semibold text-ink transition hover:text-pitch-text hover:underline hover:underline-offset-4"
                  >
                    My Account
                  </Link>
                </li>
              ) : (
                <>
                  <li>
                    <Link
                      to="/login"
                      className="inline-flex items-center rounded-md text-base font-medium text-ink-secondary transition hover:text-pitch-text hover:underline hover:underline-offset-4"
                    >
                      Log In
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/signup"
                      className="inline-flex items-center rounded-md text-base font-semibold text-pitch-text transition hover:underline hover:underline-offset-4"
                    >
                      Sign Up
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </nav>
        </div>

        {/* Bottom copyright bar */}
        <div className="flex flex-col items-center justify-between gap-2 border-t border-line py-4 text-center text-sm text-ink-muted sm:flex-row sm:text-left">
          <p>&copy; {currentYear} {APP_NAME}. All rights reserved.</p>
          <p className="font-medium text-ink-secondary">
            From the opening ball to the final over.
          </p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
