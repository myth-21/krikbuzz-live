import { Link } from 'react-router-dom';
import { APP_NAME, NAV_LINKS } from '../utils/constants.js';
import StatusBadge from './StatusBadge.jsx';

function Navbar({ status, onRecheck }) {
  return (
    <header className="sticky top-0 z-20 border-b border-stadium-700/80 bg-stadium-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="group flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-pitch-500/40 bg-pitch-500/15 font-display text-sm font-bold text-pitch-400 transition group-hover:border-pitch-400/70 group-hover:bg-pitch-500/25">
            KB
          </span>
          <div className="flex flex-col">
            <span className="font-display text-base font-bold tracking-tight text-white">
              {APP_NAME}
            </span>
            <span className="hidden text-[11px] font-medium uppercase tracking-wider text-slate-400 sm:block">
              Match Centre Foundation
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-4 sm:gap-6">
          <ul className="hidden items-center gap-5 sm:flex">
            {NAV_LINKS.map((link) => (
              <li key={link.label}>
                <Link
                  to={link.to}
                  className="text-sm font-medium text-slate-300 transition hover:text-pitch-400"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={onRecheck}
            title="Click to re-check backend /api/health"
            className="cursor-pointer transition hover:opacity-90"
          >
            <StatusBadge status={status} compact />
          </button>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;
