import { Link } from 'react-router-dom';

function NotFoundPage() {
  return (
    <section className="scoreboard-card mx-auto flex max-w-lg flex-col items-center rounded-3xl px-6 py-14 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-gold">
        404 &middot; Out of Bounds
      </p>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-ink">Page Not Found</h1>
      <p className="mt-3 text-base text-ink-secondary">
        The page you requested does not exist on Krikbuzz Live.
      </p>
      <Link
        to="/"
        className="mt-7 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-pitch px-6 text-base font-bold text-pitch-ink transition hover:bg-pitch-hover"
      >
        Back to Home
      </Link>
    </section>
  );
}

export default NotFoundPage;
