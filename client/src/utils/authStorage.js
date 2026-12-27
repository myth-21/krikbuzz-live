const AUTH_TOKEN_KEY = 'krikbuzz_auth_token';

// Store only the JWT token string. Never store passwords or secrets in browser storage.
export const getStoredToken = () => {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setStoredToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    }
  } catch {
    // Ignore storage quota or privacy mode errors gracefully
  }
};

export const clearStoredToken = () => {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage removal errors gracefully
  }
};
