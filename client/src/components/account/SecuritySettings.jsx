import { useState } from 'react';
import FormField from '../FormField.jsx';
import { changePassword } from '../../services/userService.js';

const INITIAL_FORM = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

function SecuritySettings() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    setStatusMessage(null);
  };

  const validate = () => {
    const nextErrors = {};

    if (!form.currentPassword) {
      nextErrors.currentPassword = 'Enter your current password.';
    }
    if (form.newPassword.length < 8) {
      nextErrors.newPassword = 'New password must be at least 8 characters long.';
    } else if (form.newPassword.length > 128) {
      nextErrors.newPassword = 'New password must be 128 characters or fewer.';
    } else if (form.currentPassword && form.newPassword === form.currentPassword) {
      nextErrors.newPassword = 'New password must be different from your current password.';
    }
    if (form.confirmPassword !== form.newPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const data = await changePassword(form);
      setForm(INITIAL_FORM);
      setStatusMessage({
        type: 'success',
        text: data.message || 'Password updated successfully.',
      });
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text: error.message || 'Unable to update password. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-line pb-5">
        <h2 className="font-display text-2xl font-extrabold text-ink">Security Settings</h2>
        <p className="text-base text-ink-secondary">
          Change your password regularly to keep your Krikbuzz Live account secure.
        </p>
      </div>

      {statusMessage && (
        <div
          role={statusMessage.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border-2 px-4 py-3 text-base font-semibold ${
            statusMessage.type === 'success'
              ? 'border-pitch bg-pitch-soft text-pitch-text'
              : 'border-ball bg-ball-soft text-ball'
          }`}
        >
          {statusMessage.type === 'success' ? 'Success: ' : 'Error: '}
          {statusMessage.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="max-w-xl space-y-5" noValidate>
        <FormField
          id="currentPassword"
          label="Current Password"
          type="password"
          value={form.currentPassword}
          onChange={handleChange}
          placeholder="Enter your current password"
          autoComplete="current-password"
          error={fieldErrors.currentPassword}
          disabled={isSubmitting}
        />

        <FormField
          id="newPassword"
          label="New Password"
          type="password"
          value={form.newPassword}
          onChange={handleChange}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          error={fieldErrors.newPassword}
          disabled={isSubmitting}
        />

        <FormField
          id="confirmPassword"
          label="Confirm New Password"
          type="password"
          value={form.confirmPassword}
          onChange={handleChange}
          placeholder="Re-enter your new password"
          autoComplete="new-password"
          error={fieldErrors.confirmPassword}
          disabled={isSubmitting}
        />

        <div className="rounded-xl border border-line bg-surface-muted px-4 py-3 text-sm text-ink-secondary">
          Passwords are verified and stored securely using <strong className="text-ink">bcrypt</strong>{' '}
          hashing. Your current password is never displayed or saved in browser storage.
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-[50px] cursor-pointer items-center justify-center rounded-xl bg-pitch px-7 text-base font-bold text-pitch-ink shadow-sm transition hover:bg-pitch-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Updating Password...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}

export default SecuritySettings;
