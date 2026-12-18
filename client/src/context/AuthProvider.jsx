import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './AuthContext';
import { TOKEN_KEY } from '../api/axios';
import { fetchMe, googleSignIn, loginUser } from '../api/auth';

// Keeps track of who is logged in and shares it with the whole app.
//
// Flow:
//  1. On first load, if a token is saved, ask the API "who am I?" (GET /auth/me).
//  2. login / loginWithGoogle save the returned token and user.
//  3. logout (or a 401 from any request) clears both.
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // True until we know whether the saved token is valid. Prevents protected
  // pages from redirecting to /login during that first check.
  const [isLoading, setIsLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));

  const setSession = useCallback(({ user: nextUser, token }) => {
    localStorage.setItem(TOKEN_KEY, token);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  // Step 1: restore the session from a saved token.
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    fetchMe()
      .then(setUser)
      .catch(() => logout())
      .finally(() => setIsLoading(false));
  }, [logout]);

  // The axios interceptor fires this event when any request gets a 401.
  useEffect(() => {
    window.addEventListener('auth:logout', logout);
    return () => window.removeEventListener('auth:logout', logout);
  }, [logout]);

  const login = useCallback(
    async (credentials) => {
      const session = await loginUser(credentials);
      setSession(session);
      return session.user;
    },
    [setSession]
  );

  // Also how new accounts are created: the first Google sign-in makes the account.
  const loginWithGoogle = useCallback(
    async (credential) => {
      const session = await googleSignIn(credential);
      setSession(session);
      return session.user;
    },
    [setSession]
  );

  // useMemo keeps the same object between renders unless something changed,
  // so components using the context don't re-render needlessly.
  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      loginWithGoogle,
      logout,
      setSession,
      updateUser: setUser,
    }),
    [user, isLoading, login, loginWithGoogle, logout, setSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
