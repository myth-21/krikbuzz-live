import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { APP_NAME, PLATFORM_HIGHLIGHTS } from '../utils/constants.js';
import CricketGroundVisual from '../components/CricketGroundVisual.jsx';

const EMPTY_OVER_SLOTS = [1, 2, 3, 4, 5, 6];

function HomePage() {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (location.hash === '#live-matches') {
      const target = document.getElementById('live-matches');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [location.hash]);

  return (
    <div className="space-y-14 sm:space-y-16 lg:space-y-20">
      {/* Cricket-first Hero Section */}
      <section className="scoreboard-card relative overflow-hidden rounded-3xl px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16">
        {/* Restrained broadcast top bar */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-pitch via-gold to-pitch opacity-90"
        />
        {/* Subtle floodlight atmosphere anchored behind the stadium oval */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-60 blur-3xl"
          style={{ background: 'var(--hero-glow-a)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full opacity-55 blur-3xl"
          style={{ background: 'var(--hero-glow-b)' }}
        />

        <div className="relative grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 space-y-6 lg:col-span-7">
            <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-gold-border bg-gold-soft px-3.5 py-1.5 text-sm font-bold text-gold sm:px-4">
              <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true">
                <circle cx="8" cy="8" r="5.5" />
              </svg>
              <span>Real-Time Cricket Match Centre</span>
            </span>

            <div className="space-y-4">
              <h1 className="font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[3.5rem]">
                Every ball, run &amp; wicket on{' '}
                <span className="text-pitch-text">{APP_NAME}</span>
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
                A broadcast-inspired cricket match centre designed for fans of every generation.
                Easy-to-read scoreboards, high-contrast light and dark stadium themes, and AI match
                insights.
              </p>
            </div>

            {isAuthenticated ? (
              <div className="space-y-3 pt-1">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link
                    to="/account"
                    className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-pitch px-7 text-base font-bold text-pitch-ink shadow-sm transition hover:bg-pitch-hover"
                  >
                    Open My Account
                  </Link>
                  <a
                    href="#live-matches"
                    className="inline-flex min-h-[52px] items-center justify-center rounded-xl border-2 border-line-strong bg-surface-muted px-7 text-base font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
                  >
                    View Live Matches
                  </a>
                </div>
                <p className="text-sm font-medium text-ink-muted">
                  Signed in as <strong className="text-ink">{user?.name}</strong> (Role:{' '}
                  <strong className="uppercase text-pitch-text">{user?.role}</strong>)
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                <Link
                  to="/signup"
                  className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-pitch px-7 text-base font-bold text-pitch-ink shadow-sm transition hover:bg-pitch-hover"
                >
                  Sign Up Free
                </Link>
                <Link
                  to="/login"
                  className="inline-flex min-h-[52px] items-center justify-center rounded-xl border-2 border-line-strong bg-surface-muted px-7 text-base font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
                >
                  Log In
                </Link>
              </div>
            )}
          </div>

          <div className="min-w-0 lg:col-span-5">
            <CricketGroundVisual />
          </div>
        </div>
      </section>

      {/* Live Matches Section — Honest Empty State with Broadcast Scoreboard Layout */}
      <section id="live-matches" className="scroll-mt-28 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-pitch-text">
              Broadcast Match Centre
            </p>
            <h2 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">
              Live Matches
            </h2>
          </div>

          <span className="inline-flex w-fit items-center gap-2.5 rounded-full border border-line-strong bg-surface px-4 py-1.5 text-sm font-bold text-ink-secondary">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-ink-muted" />
            <span>Status: 0 Live Matches</span>
          </span>
        </div>

        <article className="scoreboard-card relative overflow-hidden rounded-3xl">
          {/* Broadcast accent header bar */}
          <div
            aria-hidden="true"
            className="h-1 w-full bg-gradient-to-r from-pitch via-gold to-pitch opacity-80"
          />

          {/* Scoreboard top metadata bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-muted px-6 py-4 sm:px-8">
            <div className="flex items-center gap-2.5">
              <svg
                viewBox="0 0 20 20"
                className="h-5 w-5 shrink-0 text-pitch-text"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <rect x="2.5" y="4" width="15" height="12" rx="2.2" />
                <line x1="6" y1="8.5" x2="14" y2="8.5" strokeLinecap="round" />
                <line x1="6" y1="12" x2="11" y2="12" strokeLinecap="round" />
              </svg>
              <span className="text-sm font-bold uppercase tracking-wider text-ink">
                Match Scoreboard &middot; Waiting for Fixture
              </span>
            </div>
            <span className="rounded-lg border border-gold-border bg-gold-soft px-3 py-1 text-sm font-bold text-gold">
              No Active Match
            </span>
          </div>

          {/* Priority Scoreboard Layout (Honest empty slots — zero invented teams or scores) */}
          <div className="grid gap-6 border-b border-line px-6 py-7 sm:px-8 lg:grid-cols-12 lg:items-stretch">
            {/* Team Score Panels */}
            <div className="flex flex-col justify-center gap-3 lg:col-span-5">
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-muted px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-ink-muted"
                  >
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold leading-snug text-ink">Batting Team</p>
                    <p className="text-sm font-medium text-ink-muted">1st innings slot</p>
                  </div>
                </div>
                <span className="score-num shrink-0 text-4xl font-extrabold leading-none text-ink-muted sm:text-[2.75rem]">
                  &mdash;/&mdash;
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-muted px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-ink-muted"
                  >
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7">
                      <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold leading-snug text-ink">Bowling Team</p>
                    <p className="text-sm font-medium text-ink-muted">2nd innings slot</p>
                  </div>
                </div>
                <span className="score-num shrink-0 text-4xl font-extrabold leading-none text-ink-muted sm:text-[2.75rem]">
                  &mdash;/&mdash;
                </span>
              </div>
            </div>

            {/* Overs / CRR / RRR Strip */}
            <div className="grid grid-cols-3 gap-3 lg:col-span-4">
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-line bg-surface-muted px-3 py-5 text-center">
                <p className="text-sm font-bold uppercase tracking-wider text-ink-muted">Overs</p>
                <p className="score-num mt-1.5 text-4xl font-extrabold leading-none text-ink">&mdash;</p>
                <p className="mt-1.5 text-xs font-semibold text-ink-muted">Completed</p>
              </div>
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-line bg-surface-muted px-3 py-5 text-center">
                <p className="text-sm font-bold uppercase tracking-wider text-ink-muted">CRR</p>
                <p className="score-num mt-1.5 text-4xl font-extrabold leading-none text-ink">&mdash;</p>
                <p className="mt-1.5 text-xs font-semibold text-ink-muted">Run Rate</p>
              </div>
              <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-line bg-surface-muted px-3 py-5 text-center">
                <p className="text-sm font-bold uppercase tracking-wider text-ink-muted">RRR</p>
                <p className="score-num mt-1.5 text-4xl font-extrabold leading-none text-ink">&mdash;</p>
                <p className="mt-1.5 text-xs font-semibold text-ink-muted">Required</p>
              </div>
            </div>

            {/* Batting & Bowling Panel */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface-muted p-5 lg:col-span-3">
              <div className="space-y-1">
                <p className="text-sm font-bold uppercase tracking-wider text-pitch-text">
                  At the Crease
                </p>
                <p className="text-base font-bold text-ink">Awaiting batters</p>
                <p className="text-sm font-medium text-ink-muted">On strike &amp; non-strike</p>
              </div>
              <div className="border-t border-line pt-3 space-y-1">
                <p className="text-sm font-bold uppercase tracking-wider text-gold">
                  Current Bowler
                </p>
                <p className="text-base font-bold text-ink">Awaiting bowler</p>
                <p className="text-sm font-medium text-ink-muted">Spell figures pending</p>
              </div>
            </div>
          </div>

          {/* Empty over tracker strip (restrained broadcast detail) */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-surface px-6 py-3.5 sm:px-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-bold uppercase tracking-wider text-ink-muted">
                This Over
              </span>
              <div className="flex items-center gap-2" aria-label="Empty over slots, awaiting live match">
                {EMPTY_OVER_SLOTS.map((slot) => (
                  <span
                    key={slot}
                    aria-hidden="true"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-line-strong bg-surface-muted font-score text-sm font-bold text-ink-muted"
                  >
                    &middot;
                  </span>
                ))}
              </div>
            </div>
            <p className="text-sm font-medium text-ink-muted">
              Live ball-by-ball updates appear once a fixture begins.
            </p>
          </div>

          {/* Honest Empty State Action Row */}
          <div className="flex flex-col items-start justify-between gap-5 px-6 py-7 sm:flex-row sm:items-center sm:px-8">
            <div className="max-w-xl space-y-1">
              <h3 className="font-display text-xl font-bold text-ink">
                No live matches at the moment
              </h3>
              <p className="text-base leading-relaxed text-ink-secondary">
                Team scores, overs, run rates, and batter/bowler details will populate this
                broadcast scoreboard automatically when live coverage starts.
              </p>
            </div>

            {isAuthenticated ? (
              <Link
                to="/account"
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl border-2 border-pitch bg-pitch-soft px-6 text-base font-bold text-pitch-text transition hover:bg-pitch hover:text-pitch-ink"
              >
                Go to Account
              </Link>
            ) : (
              <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
                <Link
                  to="/signup"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-pitch px-6 text-base font-bold text-pitch-ink transition hover:bg-pitch-hover"
                >
                  Create Account
                </Link>
                <Link
                  to="/login"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border-2 border-line-strong bg-surface px-6 text-base font-bold text-ink transition hover:border-pitch hover:text-pitch-text"
                >
                  Log In
                </Link>
              </div>
            )}
          </div>
        </article>
      </section>

      {/* Match Centre Highlights — Even Height & Alignment */}
      <section aria-labelledby="highlights-heading" className="space-y-6">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-bold uppercase tracking-widest text-pitch-text">
            Built for Cricket Fans
          </p>
          <h2 id="highlights-heading" className="font-display text-3xl font-extrabold text-ink">
            Designed Around the Game
          </h2>
        </div>

        <div className="grid items-stretch gap-5 md:grid-cols-3 lg:gap-6">
          {PLATFORM_HIGHLIGHTS.map((item, idx) => (
            <article
              key={item.title}
              className="scoreboard-card flex h-full flex-col rounded-2xl p-7"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-gold-border bg-gold-soft font-score text-2xl font-extrabold text-gold">
                  0{idx + 1}
                </span>
                <span
                  aria-hidden="true"
                  className="h-1 w-12 rounded-full bg-pitch opacity-75"
                />
              </div>

              <h3 className="mt-5 font-display text-xl font-bold text-ink">{item.title}</h3>
              <p className="mt-2.5 text-base leading-relaxed text-ink-secondary">
                {item.description}
              </p>

              <div className="mt-auto pt-5">
                <div aria-hidden="true" className="h-px w-full bg-line" />
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

export default HomePage;
