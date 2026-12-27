import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchCurrentUser,
  loginRequest,
  signupRequest,
} from '../services/authService.js';
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../utils/authStorage.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(() => Boolean(getStoredToken()));

  const persistSession = useCallback(({ token: nextToken, user: nextUser }) => {
    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const hydrateSession = async () => {
      const existingToken = getStoredToken();
      if (!existingToken) {
        if (isMounted) setIsInitializing(false);
        return;
      }

      try {
        const data = await fetchCurrentUser();
        if (isMounted) {
          setUser(data.user);
        }
      } catch (error) {
        // Clear only if the backend explicitly rejected the token
        if (error.status === 401 && isMounted) {
          logout();
        }
      } finally {
        if (isMounted) setIsInitializing(false);
      }
    };

    hydrateSession();

    return () => {
      isMounted = false;
    };
  }, [logout]);

  const signup = useCallback(
    async ({ name, email, password }) => {
      const data = await signupRequest({ name, email, password });
      persistSession(data);
      return data;
    },
    [persistSession]
  );

  const login = useCallback(
    async ({ email, password }) => {
      const data = await loginRequest({ email, password });
      persistSession(data);
      return data;
    },
    [persistSession]
  );

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isAdmin: user?.role === 'admin',
      isInitializing,
      signup,
      login,
      logout,
      updateUser,
    }),
    [user, token, isInitializing, signup, login, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
