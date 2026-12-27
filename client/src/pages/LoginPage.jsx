import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import CricketBrandMark from '../components/CricketBrandMark.jsx';
import { useAuth } from '../hooks/useAuth.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectPath = location.state?.from || '/account';

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    setServerError('');
  };

  const validate = () => {
    const nextErrors = {};
    const email = form.email.trim();

    if (!email || !EMAIL_REGEX.test(email)) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (!form.password) {
      nextErrors.password = 'Enter your password.';
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    setServerError('');

    try {
      await login({
        email: form.email.trim(),
        password: form.password,
      });
      navigate(redirectPath, { replace: true });
    } catch (error) {
      setServerError(error.message || 'Unable to log in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="scoreboard-card mx-auto max-w-lg rounded-3xl p-7 sm:p-10">
      <div className="mb-7 flex items-start gap-4">
        <CricketBrandMark size="lg" />
        <div className="space-y-1">
          <p className="text-sm font-bold uppercase tracking-wider text-pitch-text">
            Member Access
          </p>
          <h1 className="font-display text-3xl font-extrabold text-ink">
            Log in to Krikbuzz Live
          </h1>
          <p className="text-base text-ink-secondary">
            Access your account and follow the match centre.
          </p>
        </div>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mb-6 rounded-xl border-2 border-ball bg-ball-soft px-4 py-3 text-base font-semibold text-ball"
        >
          Login Failed: {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormField
          id="email"
          label="Email"
          type="email"
          value={form.email}
          onChange={handleChange}
          placeholder="virat@example.com"
          autoComplete="email"
          error={fieldErrors.email}
          disabled={isSubmitting}
        />

        <FormField
          id="password"
          label="Password"
          type="password"
          value={form.password}
          onChange={handleChange}
          placeholder="Enter your password"
          autoComplete="current-password"
          error={fieldErrors.password}
          disabled={isSubmitting}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 min-h-[52px] w-full cursor-pointer rounded-xl bg-pitch px-5 text-base font-bold text-pitch-ink shadow-sm transition hover:bg-pitch-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Logging in...' : 'Log In'}
        </button>
      </form>

      <p className="mt-7 text-center text-base text-ink-secondary">
        New to Krikbuzz Live?{' '}
        <Link to="/signup" className="font-bold text-pitch-text underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </section>
  );
}

export default LoginPage;
