import { useOutletContext } from 'react-router-dom';
import FeatureCard from '../components/FeatureCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { API_BASE_URL, APP_NAME, ARCHITECTURE_MODULES } from '../utils/constants.js';

function HomePage() {
  const { health } = useOutletContext();
  const { status, payload, error, recheck } = health;

  return (
    <div className="space-y-12">
      <section className="relative overflow-hidden rounded-2xl border border-stadium-700/90 bg-stadium-900/75 p-7 shadow-2xl shadow-black/40 sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-pitch-500/10 blur-3xl" />

        <div className="relative max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-pitch-500/35 bg-pitch-500/10 px-3 py-1 font-mono text-xs font-medium uppercase tracking-wider text-pitch-400">
              Phase 1 &middot; Foundation Ready
            </span>
            <StatusBadge status={status} />
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
              {APP_NAME}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              A Real-Time Cricket Match Centre with AI. This Phase 1 workspace establishes a clean,
              modular React + Vite frontend and an Express + MongoDB backend ready for upcoming
              phases.
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-stadium-700/80 bg-stadium-950/75 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                API Health Endpoint Check
              </p>
              <p className="font-mono text-xs text-slate-300 sm:text-sm">
                GET {API_BASE_URL}/health
              </p>
              {status === 'online' && payload && (
                <p className="font-mono text-xs text-pitch-400">
                  Response: {JSON.stringify(payload)}
                </p>
              )}
              {status === 'offline' && error && (
                <p className="text-xs text-scoreboard-amber">{error}</p>
              )}
            </div>

            <button
              type="button"
              onClick={recheck}
              disabled={status === 'checking'}
              className="shrink-0 cursor-pointer rounded-lg border border-pitch-500/50 bg-pitch-500/15 px-4 py-2 text-xs font-semibold text-pitch-400 transition hover:bg-pitch-500/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {status === 'checking' ? 'Checking...' : 'Re-check API'}
            </button>
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              Architecture Foundation
            </h2>
            <p className="text-sm text-slate-400">
              Clean separation of concerns before real-time match features are layered in.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ARCHITECTURE_MODULES.map((module) => (
            <FeatureCard
              key={module.title}
              phase={module.phase}
              title={module.title}
              description={module.description}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

export default HomePage;
