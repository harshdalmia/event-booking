import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Navbar } from './Navbar';
import { TOKEN_KEY } from '../api/client';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { admin, jane } from '../test/fixtures';

describe('Navbar', () => {
  it('shows log in and sign up links to a logged-out visitor', async () => {
    mockApi({});

    renderWithProviders(<Navbar />);

    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument();
  });

  it("shows a logged-in user's name, their bookings link and log out, but no admin link", async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: jane } } });

    renderWithProviders(<Navbar />, { token: 'saved-token' });

    expect(await screen.findByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My bookings' })).toHaveAttribute('href', '/bookings');
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
  });

  it('shows the admin link to an admin', async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: admin } } });

    renderWithProviders(<Navbar />, { token: 'admin-token' });

    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });

  it('logs out: clears the token and shows the log in link again', async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: jane } } });
    const { user } = renderWithProviders(<Navbar />, { token: 'saved-token' });

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});
