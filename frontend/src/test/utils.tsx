import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, type InitialEntry } from 'react-router';
import { AuthProvider } from '../context/AuthContext';
import { TOKEN_KEY } from '../api/client';

interface Options {
  /** Starting URL, or a location object with state. */
  route?: InitialEntry;
  /** Pretend this token is already saved, as if the user logged in earlier. */
  token?: string;
}

/** Renders with the same providers as the real app: React Query, router and auth. */
export function renderWithProviders(ui: ReactElement, { route = '/', token }: Options = {}) {
  if (token) localStorage.setItem(TOKEN_KEY, token);

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    user: userEvent.setup(),
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <AuthProvider>{ui}</AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}
