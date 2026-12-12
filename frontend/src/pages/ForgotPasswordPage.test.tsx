import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { ForgotPasswordPage } from './ForgotPasswordPage';
import { mockApi, pending } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';

const GENERIC_MESSAGE = "If an account exists for that email, we've sent a password reset link.";

function renderForgot() {
  return renderWithProviders(
    <Routes>
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    </Routes>,
    { route: '/forgot-password' },
  );
}

describe('ForgotPasswordPage', () => {
  it('shows an email field, a submit button and a way back to log in', () => {
    mockApi({});
    renderForgot();

    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByRole('button', { name: 'Send reset link' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to log in/i })).toHaveAttribute('href', '/login');
  });

  it('validates the email before sending anything', async () => {
    const { calls } = mockApi({});
    const { user } = renderForgot();

    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("sends the email and shows the server's message in place of the form", async () => {
    const { calls } = mockApi({
      'POST /api/auth/forgot-password': { status: 200, body: { message: GENERIC_MESSAGE } },
    });
    const { user } = renderForgot();

    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByRole('status')).toHaveTextContent(GENERIC_MESSAGE);
    expect(calls[0].body).toEqual({ email: 'jane@example.com' });
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });

  it('shows the server message when rate limited', async () => {
    mockApi({
      'POST /api/auth/forgot-password': {
        status: 429,
        body: { message: 'Too many password reset requests. Please try again later.' },
      },
    });
    const { user } = renderForgot();

    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many password reset requests');
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('disables the button while sending', async () => {
    mockApi({ 'POST /api/auth/forgot-password': () => pending() });
    const { user } = renderForgot();

    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByRole('button', { name: /sending/i })).toBeDisabled();
  });
});
