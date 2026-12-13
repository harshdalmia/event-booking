import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { ProtectedRoute } from './ProtectedRoute';
import { Navbar } from './Navbar';
import { LoginPage } from '../pages/LoginPage';
import { MyBookingsPage } from '../pages/MyBookingsPage';
import { TOKEN_KEY } from '../api/client';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { jane } from '../test/fixtures';

function renderApp() {
  return renderWithProviders(
    <>
      <Navbar />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/bookings" element={<MyBookingsPage />} />
        </Route>
      </Routes>
    </>,
    { route: '/bookings', token: 'saved-token' },
  );
}

describe('session expiring while the app is open', () => {
  it('logs the user out and sends them to log in with an explanation', async () => {
    // The saved token was valid when the app loaded, but has expired by the next request.
    mockApi({
      'GET /api/auth/me': { status: 200, body: { user: jane } },
      'GET /api/bookings/me': { status: 401, body: { message: 'Invalid or expired token' } },
    });

    renderApp();

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Your session has expired. Please log in again.');
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('brings the user back to the page they were on after logging in again', async () => {
    let tokenValid = false;
    mockApi({
      'GET /api/auth/me': { status: 200, body: { user: jane } },
      'GET /api/bookings/me': () =>
        tokenValid
          ? { status: 200, body: { bookings: [] } }
          : { status: 401, body: { message: 'Invalid or expired token' } },
      'POST /api/auth/login': () => {
        tokenValid = true;
        return { status: 200, body: { token: 'fresh-token', user: jane } };
      },
    });
    const { user } = renderApp();

    await screen.findByRole('heading', { name: 'Log in' });
    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
    expect(screen.queryByText(/session has expired/)).not.toBeInTheDocument();
  });
});
