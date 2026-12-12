import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { RegisterPage } from './RegisterPage';
import { TOKEN_KEY } from '../api/client';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { jane } from '../test/fixtures';

function renderRegister() {
  return renderWithProviders(
    <Routes>
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/" element={<h1>Home page</h1>} />
    </Routes>,
    { route: '/register' },
  );
}

async function fillAndSubmit(
  user: ReturnType<typeof renderRegister>['user'],
  { name = '', email = '', password = '' },
) {
  if (name) await user.type(screen.getByLabelText('Name'), name);
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
}

describe('RegisterPage', () => {
  it('shows name, email and password fields', () => {
    mockApi({});
    renderRegister();

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute('href', '/login');
  });

  it('validates before sending anything', async () => {
    const { calls } = mockApi({});
    const { user } = renderRegister();

    await fillAndSubmit(user, { email: 'not-an-email', password: 'short' });

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('creates the account, logs in automatically and goes to the home page', async () => {
    const { calls } = mockApi({
      'POST /api/auth/register': { status: 201, body: { user: jane } },
      'POST /api/auth/login': { status: 200, body: { token: 'new-token', user: jane } },
    });
    const { user } = renderRegister();

    await fillAndSubmit(user, { name: 'Jane Doe', email: 'jane@example.com', password: 'Password123!' });

    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /api/auth/register', 'POST /api/auth/login']);
    expect(calls[0].body).toEqual({ name: 'Jane Doe', email: 'jane@example.com', password: 'Password123!' });
    expect(localStorage.getItem(TOKEN_KEY)).toBe('new-token');
  });

  it('shows the server message when the email is already registered', async () => {
    mockApi({ 'POST /api/auth/register': { status: 409, body: { message: 'Email is already registered' } } });
    const { user } = renderRegister();

    await fillAndSubmit(user, { name: 'Jane Doe', email: 'jane@example.com', password: 'Password123!' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already registered');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});
