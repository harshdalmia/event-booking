import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { ResetPasswordPage } from './ResetPasswordPage';
import { LoginPage } from './LoginPage';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';

const TOKEN = 'a'.repeat(64);

function renderReset(route = `/reset-password?token=${TOKEN}`) {
  return renderWithProviders(
    <Routes>
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<h1>Forgot password page</h1>} />
    </Routes>,
    { route },
  );
}

async function fillAndSubmit(user: ReturnType<typeof renderReset>['user'], password: string, confirm: string) {
  if (password) await user.type(screen.getByLabelText('New password'), password);
  if (confirm) await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Reset password' }));
}

describe('ResetPasswordPage', () => {
  it('explains the link is invalid, with a way to get a new one, when the token is missing', () => {
    mockApi({});
    renderReset('/reset-password');

    expect(screen.getByRole('alert')).toHaveTextContent(/invalid or has expired/i);
    expect(screen.getByRole('link', { name: /request a new link/i })).toHaveAttribute('href', '/forgot-password');
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });

  it('shows the new password and confirm fields', () => {
    mockApi({});
    renderReset();

    expect(screen.getByLabelText('New password')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Confirm new password')).toHaveAttribute('type', 'password');
  });

  it.each([
    ['a short password', 'short', 'short', 'Password must be at least 8 characters'],
    ['passwords that do not match', 'BrandNewPass456!', 'Different456!', 'Passwords do not match'],
  ])('validates %s before sending anything', async (_label, password, confirm, message) => {
    const { calls } = mockApi({});
    const { user } = renderReset();

    await fillAndSubmit(user, password, confirm);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('resets the password and sends the user to log in with a success message', async () => {
    const { calls } = mockApi({
      'POST /api/auth/reset-password': {
        status: 200,
        body: { message: 'Your password has been reset. You can now log in.' },
      },
    });
    const { user } = renderReset();

    await fillAndSubmit(user, 'BrandNewPass456!', 'BrandNewPass456!');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Your password has been reset. You can now log in.');
    expect(calls[0].body).toEqual({ token: TOKEN, password: 'BrandNewPass456!' });
  });

  it('shows the server message and a way to get a new link when the link is rejected', async () => {
    mockApi({
      'POST /api/auth/reset-password': {
        status: 400,
        body: { message: 'This reset link is invalid or has expired. Please request a new one.' },
      },
    });
    const { user } = renderReset();

    await fillAndSubmit(user, 'BrandNewPass456!', 'BrandNewPass456!');

    expect(await screen.findByRole('alert')).toHaveTextContent('This reset link is invalid or has expired');
    expect(screen.getByRole('link', { name: /request a new link/i })).toHaveAttribute('href', '/forgot-password');
  });
});
