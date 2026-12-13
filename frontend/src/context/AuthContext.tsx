import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { clearToken, getToken, onUnauthorized, setToken } from '../api/client';
import { getMe, loginRequest, registerRequest, type LoginInput, type RegisterInput, type User } from '../api/auth';

export interface AuthContextValue {
  user: User | null;
  /** True only while a saved token is being checked with /auth/me. */
  isLoading: boolean;
  /** True after the server rejected the token mid-session, until the next login. */
  sessionExpired: boolean;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export const meQueryKey = (token: string | null) => ['auth', 'me', token] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [sessionExpired, setSessionExpired] = useState(false);

  const me = useQuery({
    queryKey: meQueryKey(token),
    queryFn: getMe,
    enabled: token !== null,
    staleTime: Infinity,
    retry: false,
  });

  // Any request whose token the server rejects (expired, user deleted...) ends the session.
  // The API client has already removed the token; this updates the app to match.
  useEffect(
    () =>
      onUnauthorized(() => {
        setTokenState(null);
        setSessionExpired(true);
        queryClient.clear();
      }),
    [queryClient],
  );

  const login = useCallback(
    async (input: LoginInput) => {
      const { token: newToken, user } = await loginRequest(input);
      setToken(newToken);
      setSessionExpired(false);
      // Seed the cache so the new token doesn't trigger an extra /auth/me request.
      queryClient.setQueryData(meQueryKey(newToken), user);
      setTokenState(newToken);
      return user;
    },
    [queryClient],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      await registerRequest(input);
      return login({ email: input.email, password: input.password });
    },
    [login],
  );

  const logout = useCallback(() => {
    clearToken();
    setTokenState(null);
    setSessionExpired(false);
    // Drop everything cached for this user (bookings etc.).
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: token ? (me.data ?? null) : null,
      isLoading: token !== null && me.isPending,
      sessionExpired,
      login,
      register,
      logout,
    }),
    [token, me.data, me.isPending, sessionExpired, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
