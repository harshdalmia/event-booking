import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { ProtectedRoute } from './ProtectedRoute';
import { mockApi, pending } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { jane } from '../test/fixtures';

function LoginProbe() {
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname;
  return <h1>Login page (from {from ?? 'nowhere'})</h1>;
}

function renderProtected(token?: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginProbe />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/bookings" element={<h1>My bookings page</h1>} />
      </Route>
    </Routes>,
    { route: '/bookings', token },
  );
}

describe('ProtectedRoute', () => {
  it('sends a logged-out user to /login and remembers where they were going', async () => {
    mockApi({});

    renderProtected();

    expect(await screen.findByRole('heading', { name: 'Login page (from /bookings)' })).toBeInTheDocument();
  });

  it('shows the page to a logged-in user', async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: jane } } });

    renderProtected('saved-token');

    expect(await screen.findByRole('heading', { name: 'My bookings page' })).toBeInTheDocument();
  });

  it('shows a loading state, not a redirect, while checking a saved token', () => {
    mockApi({ 'GET /api/auth/me': () => pending() });

    renderProtected('saved-token');

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /login page/i })).not.toBeInTheDocument();
  });
});
