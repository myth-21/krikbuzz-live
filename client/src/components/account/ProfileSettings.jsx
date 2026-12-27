import { useEffect, useState } from 'react';
import FormField from '../FormField.jsx';
import { updateProfileName } from '../../services/userService.js';

function ProfileSettings({ user, onProfileUpdated }) {
  const [name, setName] = useState(user?.name || '');
  const [fieldError, setFieldError] = useState('');
  const [statusMessage, setStatusMessage] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
  }, [user?.name]);

  const trimmedName = name.trim();
  const isUnchanged = trimmedName === (user?.name || '');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatusMessage(null);

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setFieldError('Display name must be between 2 and 80 characters.');
      return;
    }

    setFieldError('');
    setIsSaving(true);

    try {
      const data = await updateProfileName({ name: trimmedName });
      onProfileUpdated(data.user);
      setStatusMessage({
        type: 'success',
        text: data.message || 'Profile updated successfully.',
      });
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text: error.message || 'Unable to save profile changes. Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-line pb-5">
        <h2 className="font-display text-2xl font-extrabold text-ink">Profile Settings</h2>
        <p className="text-base text-ink-secondary">
          Update the display name shown across your Krikbuzz Live account.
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
          {statusMessage.type === 'success' ? 'Saved: ' : 'Error: '}
          {statusMessage.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="max-w-xl space-y-5" noValidate>
        <FormField
          id="profile-name"
          label="Display Name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setFieldError('');
            setStatusMessage(null);
          }}
          placeholder="Your full name"
          autoComplete="name"
          error={fieldError}
          disabled={isSaving}
        />

        <div className="space-y-2">
          <label
            htmlFor="profile-email"
            className="block text-sm font-bold uppercase tracking-wide text-ink-secondary"
          >
            Email Address (Read-only)
          </label>
          <input
            id="profile-email"
            type="email"
            value={user?.email || ''}
            readOnly
            disabled
            className="min-h-[48px] w-full cursor-not-allowed rounded-xl border-2 border-line bg-surface-muted px-4 py-2.5 text-base font-medium text-ink-secondary"
          />
          <p className="text-sm text-ink-muted">
            Your registered email cannot be changed at this time.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-muted px-4 py-3">
          <p className="text-sm font-bold uppercase tracking-wide text-ink-muted">Account Role</p>
          <p className="mt-1 text-base font-semibold capitalize text-ink">
            {user?.role}{' '}
            <span className="font-normal text-ink-muted">
              (assigned by the system and cannot be edited here)
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={isSaving || isUnchanged}
            className="inline-flex min-h-[50px] cursor-pointer items-center justify-center rounded-xl bg-pitch px-7 text-base font-bold text-pitch-ink shadow-sm transition hover:bg-pitch-hover disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isSaving ? 'Saving Changes...' : 'Save Changes'}
          </button>

          {!isUnchanged && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setName(user?.name || '');
                setFieldError('');
                setStatusMessage(null);
              }}
              className="inline-flex min-h-[50px] cursor-pointer items-center justify-center rounded-xl border-2 border-line-strong bg-surface px-5 text-base font-bold text-ink transition hover:border-pitch hover:text-pitch-text disabled:opacity-60"
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export default ProfileSettings;
