import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { LoginPage } from './LoginPage';
import { TOKEN_KEY } from '../api/client';
import { mockApi, pending } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { jane } from '../test/fixtures';

function renderLogin(route: Parameters<typeof renderWithProviders>[1] = {}) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<h1>Home page</h1>} />
      <Route path="/bookings" element={<h1>My bookings page</h1>} />
    </Routes>,
    { route: '/login', ...route },
  );
}

async function fillAndSubmit(user: ReturnType<typeof renderLogin>['user'], email: string, password: string) {
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('LoginPage', () => {
  it('shows email and password fields and a submit button', () => {
    mockApi({});
    renderLogin();

    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign up/i })).toHaveAttribute('href', '/register');
  });

  it('links to the forgot password page', () => {
    mockApi({});
    renderLogin();

    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
  });

  it('shows a message passed by the previous page, such as after a password reset', () => {
    mockApi({});
    renderLogin({ route: { pathname: '/login', state: { message: 'Your password has been reset.' } } });

    expect(screen.getByRole('status')).toHaveTextContent('Your password has been reset.');
  });

  it('validates before sending anything', async () => {
    const { calls } = mockApi({});
    const { user } = renderLogin();

    await fillAndSubmit(user, 'not-an-email', '');

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('logs in, saves the token and goes to the home page', async () => {
    const { calls } = mockApi({
      'POST /api/auth/login': { status: 200, body: { token: 'new-token', user: jane } },
    });
    const { user } = renderLogin();

    await fillAndSubmit(user, 'jane@example.com', 'Password123!');

    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('new-token');
    expect(calls[0].body).toEqual({ email: 'jane@example.com', password: 'Password123!' });
  });

  it('goes back to the page that sent the user to login', async () => {
    mockApi({ 'POST /api/auth/login': { status: 200, body: { token: 'new-token', user: jane } } });
    const { user } = renderLogin({
      route: { pathname: '/login', state: { from: { pathname: '/bookings' } } },
    });

    await fillAndSubmit(user, 'jane@example.com', 'Password123!');

    expect(await screen.findByRole('heading', { name: 'My bookings page' })).toBeInTheDocument();
  });

  it.each([
    [401, 'Invalid email or password'],
    [429, 'Too many failed login attempts. Please try again later.'],
  ])('shows the server message for a %i and stays on the page', async (status, message) => {
    mockApi({ 'POST /api/auth/login': { status, body: { message } } });
    const { user } = renderLogin();

    await fillAndSubmit(user, 'jane@example.com', 'WrongPassword1!');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('disables the button while logging in', async () => {
    mockApi({ 'POST /api/auth/login': () => pending() });
    const { user } = renderLogin();

    await fillAndSubmit(user, 'jane@example.com', 'Password123!');

    expect(await screen.findByRole('button', { name: /logging in/i })).toBeDisabled();
  });

  it('sends an already logged-in user to the home page', async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: jane } } });

    renderLogin({ token: 'saved-token' });

    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
  });
});
