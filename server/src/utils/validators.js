const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateName = (rawName, errors) => {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (name.length < 2 || name.length > 80) {
    errors.push('Name must be between 2 and 80 characters.');
  }
  return name;
};

export const validateSignupInput = (payload = {}) => {
  const errors = [];

  const name = validateName(payload.name, errors);
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long.');
  } else if (password.length > 128) {
    errors.push('Password must be 128 characters or fewer.');
  }

  // Note: `role` is intentionally ignored here so users can never self-assign admin on signup.
  return {
    valid: errors.length === 0,
    errors,
    data: { name, email, password },
  };
};

export const validateLoginInput = (payload = {}) => {
  const errors = [];

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  if (!password) {
    errors.push('Password is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { email, password },
  };
};

export const validateProfileUpdateInput = (payload = {}) => {
  const errors = [];
  const name = validateName(payload.name, errors);

  // Only `name` is allowed; `email`, `role`, and `password` are intentionally ignored.
  return {
    valid: errors.length === 0,
    errors,
    data: { name },
  };
};

export const validatePasswordChangeInput = (payload = {}) => {
  const errors = [];

  const currentPassword =
    typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
  const newPassword = typeof payload.newPassword === 'string' ? payload.newPassword : '';
  const confirmPassword =
    typeof payload.confirmPassword === 'string' ? payload.confirmPassword : undefined;

  if (!currentPassword) {
    errors.push('Current password is required.');
  }

  if (newPassword.length < 8) {
    errors.push('New password must be at least 8 characters long.');
  } else if (newPassword.length > 128) {
    errors.push('New password must be 128 characters or fewer.');
  }

  if (confirmPassword !== undefined && confirmPassword !== newPassword) {
    errors.push('New password and confirmation do not match.');
  }

  if (currentPassword && newPassword && currentPassword === newPassword) {
    errors.push('New password must be different from your current password.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { currentPassword, newPassword },
  };
};
