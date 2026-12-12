import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, clearToken, getToken, setToken } from '../api/client';
import { getMe, loginRequest, registerRequest, type LoginInput, type RegisterInput, type User } from '../api/auth';

export interface AuthContextValue {
  user: User | null;
  /** True only while a saved token is being checked with /auth/me. */
  isLoading: boolean;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export const meQueryKey = (token: string | null) => ['auth', 'me', token] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState<string | null>(() => getToken());

  const me = useQuery({
    queryKey: meQueryKey(token),
    queryFn: getMe,
    enabled: token !== null,
    staleTime: Infinity,
    retry: false,
  });

  // A saved token the server no longer accepts (expired, user deleted...) is thrown away.
  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) {
      clearToken();
      setTokenState(null);
    }
  }, [me.error]);

  const login = useCallback(
    async (input: LoginInput) => {
      const { token: newToken, user } = await loginRequest(input);
      setToken(newToken);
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
    // Drop everything cached for this user (bookings etc.).
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: token ? (me.data ?? null) : null,
      isLoading: token !== null && me.isPending,
      login,
      register,
      logout,
    }),
    [token, me.data, me.isPending, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
