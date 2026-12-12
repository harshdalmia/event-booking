import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { AdminRoute } from './AdminRoute';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { admin, jane } from '../test/fixtures';

function renderAdmin(token?: string) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={<h1>Home page</h1>} />
      <Route path="/login" element={<h1>Login page</h1>} />
      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<h1>Admin page</h1>} />
      </Route>
    </Routes>,
    { route: '/admin', token },
  );
}

describe('AdminRoute', () => {
  it('shows the page to an admin', async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: admin } } });

    renderAdmin('admin-token');

    expect(await screen.findByRole('heading', { name: 'Admin page' })).toBeInTheDocument();
  });

  it('sends a regular user to the home page', async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: jane } } });

    renderAdmin('user-token');

    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
  });

  it('sends a logged-out visitor to /login', async () => {
    mockApi({});

    renderAdmin();

    expect(await screen.findByRole('heading', { name: 'Login page' })).toBeInTheDocument();
  });
});
