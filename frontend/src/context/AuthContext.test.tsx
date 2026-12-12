import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { useAuth } from '../hooks/useAuth';
import { TOKEN_KEY } from '../api/client';
import { mockApi, pending } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { jane } from '../test/fixtures';

/** Shows the auth state as text so tests can read it. */
function Probe() {
  const { user, isLoading, login, logout } = useAuth();
  if (isLoading) return <p>loading</p>;
  return (
    <div>
      <p>{user ? `signed in as ${user.email} (${user.role})` : 'anonymous'}</p>
      <button onClick={() => login({ email: 'jane@example.com', password: 'Password123!' })}>login</button>
      <button onClick={logout}>logout</button>
    </div>
  );
}

describe('AuthProvider / useAuth', () => {
  it('starts anonymous without calling the API when no token is saved', async () => {
    const { calls } = mockApi({});

    renderWithProviders(<Probe />);

    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('restores the user from a saved token via /auth/me', async () => {
    const { calls } = mockApi({ 'GET /api/auth/me': { status: 200, body: { user: jane } } });

    renderWithProviders(<Probe />, { token: 'saved-token' });

    expect(await screen.findByText('signed in as jane@example.com (USER)')).toBeInTheDocument();
    expect(calls[0].headers.get('Authorization')).toBe('Bearer saved-token');
  });

  it('is loading while /auth/me is in flight', () => {
    mockApi({ 'GET /api/auth/me': () => pending() });

    renderWithProviders(<Probe />, { token: 'saved-token' });

    expect(screen.getByText('loading')).toBeInTheDocument();
  });

  it('clears an expired or invalid saved token', async () => {
    mockApi({ 'GET /api/auth/me': { status: 401, body: { message: 'Invalid or expired token' } } });

    renderWithProviders(<Probe />, { token: 'expired-token' });

    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('login saves the token and sets the user', async () => {
    const { calls } = mockApi({
      'POST /api/auth/login': { status: 200, body: { token: 'new-token', user: jane } },
    });
    const { user } = renderWithProviders(<Probe />);

    await user.click(await screen.findByRole('button', { name: 'login' }));

    expect(await screen.findByText('signed in as jane@example.com (USER)')).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('new-token');
    expect(calls[0].body).toEqual({ email: 'jane@example.com', password: 'Password123!' });
  });

  it('logout clears the token and the user', async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: jane } } });
    const { user } = renderWithProviders(<Probe />, { token: 'saved-token' });
    await screen.findByText(/signed in as/);

    await user.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});
