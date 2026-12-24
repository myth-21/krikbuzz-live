import { Link } from 'react-router-dom';

function NotFoundPage() {
  return (
    <section className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-stadium-700 bg-stadium-900/75 px-6 py-14 text-center">
      <p className="font-mono text-sm font-semibold uppercase tracking-widest text-scoreboard-amber">
        404 &middot; Out of Bounds
      </p>
      <h1 className="mt-3 font-display text-3xl font-bold text-white">Page Not Found</h1>
      <p className="mt-3 text-sm text-slate-400">
        The route you requested does not exist in the Phase 1 match centre shell.
      </p>
      <Link
        to="/"
        className="mt-6 rounded-lg border border-pitch-500/50 bg-pitch-500/15 px-5 py-2.5 text-sm font-semibold text-pitch-400 transition hover:bg-pitch-500/25"
      >
        Back to Home
      </Link>
    </section>
  );
}

export default NotFoundPage;
