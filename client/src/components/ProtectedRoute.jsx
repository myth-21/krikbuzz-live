import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

function ProtectedRoute({ children, requiredRole }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="scoreboard-card mx-auto max-w-md rounded-2xl p-8 text-center">
        <p className="text-base font-semibold text-ink-secondary">Verifying your session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requiredRole && user?.role !== requiredRole) {
    return (
      <section className="scoreboard-card mx-auto max-w-lg rounded-2xl border-2 border-ball p-8 text-center">
        <p className="text-sm font-bold uppercase tracking-widest text-ball">
          403 &middot; Access Denied
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-ink">
          Admin Access Required
        </h1>
        <p className="mt-3 text-base text-ink-secondary">
          Your current role (<strong className="uppercase text-ink">{user?.role}</strong>) does not
          have permission to view this page.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-pitch px-6 text-base font-bold text-pitch-ink transition hover:bg-pitch-hover"
        >
          Back to Home
        </Link>
      </section>
    );
  }

  return children;
}

export default ProtectedRoute;
