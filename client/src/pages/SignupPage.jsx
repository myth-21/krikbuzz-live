import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import CricketBrandMark from '../components/CricketBrandMark.jsx';
import { useAuth } from '../hooks/useAuth.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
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
    const name = form.name.trim();
    const email = form.email.trim();

    if (name.length < 2 || name.length > 80) {
      nextErrors.name = 'Name must be between 2 and 80 characters.';
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (form.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters long.';
    }
    if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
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
      await signup({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate('/account', { replace: true });
    } catch (error) {
      setServerError(error.message || 'Unable to create account. Please try again.');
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
            Join as a Fan
          </p>
          <h1 className="font-display text-3xl font-extrabold text-ink">Create your account</h1>
          <p className="text-base text-ink-secondary">
            New accounts receive the <strong className="uppercase text-ink">fan</strong> role by
            default.
          </p>
        </div>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mb-6 rounded-xl border-2 border-ball bg-ball-soft px-4 py-3 text-base font-semibold text-ball"
        >
          Signup Failed: {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormField
          id="name"
          label="Full Name"
          value={form.name}
          onChange={handleChange}
          placeholder="Rohit Sharma"
          autoComplete="name"
          error={fieldErrors.name}
          disabled={isSubmitting}
        />

        <FormField
          id="email"
          label="Email"
          type="email"
          value={form.email}
          onChange={handleChange}
          placeholder="rohit@example.com"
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
          placeholder="At least 8 characters"
          autoComplete="new-password"
          error={fieldErrors.password}
          disabled={isSubmitting}
        />

        <FormField
          id="confirmPassword"
          label="Confirm Password"
          type="password"
          value={form.confirmPassword}
          onChange={handleChange}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          error={fieldErrors.confirmPassword}
          disabled={isSubmitting}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 min-h-[52px] w-full cursor-pointer rounded-xl bg-pitch px-5 text-base font-bold text-pitch-ink shadow-sm transition hover:bg-pitch-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Creating account...' : 'Sign Up'}
        </button>
      </form>

      <p className="mt-7 text-center text-base text-ink-secondary">
        Already have an account?{' '}
        <Link to="/login" className="font-bold text-pitch-text underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </section>
  );
}

export default SignupPage;
