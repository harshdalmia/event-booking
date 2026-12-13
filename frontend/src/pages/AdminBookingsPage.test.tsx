import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { AdminBookingsPage } from './AdminBookingsPage';
import { mockApi, pending, type MockRequest } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { adminBookingFixture, pageOf } from '../test/fixtures';

function lastParams(calls: MockRequest[]) {
  return Object.fromEntries(new URL(calls.at(-1)!.path, 'http://localhost').searchParams);
}

describe('AdminBookingsPage', () => {
  it('shows a loading state', () => {
    mockApi({ 'GET /api/bookings': () => pending() });

    renderWithProviders(<AdminBookingsPage />);

    expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
  });

  it('shows an error when bookings cannot be loaded', async () => {
    mockApi({ 'GET /api/bookings': { status: 500, body: { message: 'Internal server error' } } });

    renderWithProviders(<AdminBookingsPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load bookings/i);
  });

  it('shows a message when there are no bookings', async () => {
    mockApi({ 'GET /api/bookings': { status: 200, body: { bookings: [], pagination: pageOf([], 1, 20) } } });

    renderWithProviders(<AdminBookingsPage />);

    expect(await screen.findByText('No bookings found.')).toBeInTheDocument();
  });

  it("lists every user's bookings with user, event, tickets, total and status, 20 per page", async () => {
    const bookings = [
      adminBookingFixture({ tickets: 3, totalPrice: 1497 }, { name: 'Rock Night' }, { name: 'Jane Doe', email: 'jane@example.com' }),
      adminBookingFixture({ status: 'CANCELLED' }, { name: 'Jazz Evening' }, { name: 'Sam Lee', email: 'sam@example.com' }),
    ];
    const { calls } = mockApi({ 'GET /api/bookings': { status: 200, body: { bookings, pagination: pageOf(bookings, 1, 20) } } });

    renderWithProviders(<AdminBookingsPage />);

    const janeRow = await screen.findByRole('row', { name: /Jane Doe/ });
    expect(janeRow).toHaveTextContent('jane@example.com');
    expect(janeRow).toHaveTextContent('Rock Night');
    expect(janeRow).toHaveTextContent('3');
    expect(janeRow).toHaveTextContent('₹1,497.00');
    expect(janeRow).toHaveTextContent('Confirmed');
    expect(screen.getByRole('row', { name: /Sam Lee/ })).toHaveTextContent('Cancelled');
    expect(lastParams(calls)).toEqual({ page: '1', pageSize: '20' });
  });

  it('filters by status and goes back to page 1', async () => {
    const { calls } = mockApi({
      'GET /api/bookings': { status: 200, body: { bookings: [adminBookingFixture()], pagination: pageOf([], 1, 20, 1) } },
    });
    const { user } = renderWithProviders(<AdminBookingsPage />);
    await screen.findByRole('row', { name: /Jane Doe/ });

    await user.selectOptions(screen.getByLabelText('Status'), 'Cancelled');

    await waitFor(() => expect(lastParams(calls)).toEqual({ status: 'CANCELLED', page: '1', pageSize: '20' }));
  });

  it('pages through bookings', async () => {
    const { calls } = mockApi({
      'GET /api/bookings': (req) => {
        const page = Number(new URL(req.path, 'http://localhost').searchParams.get('page'));
        const bookings = [adminBookingFixture({}, { name: `Show ${page}` })];
        return { status: 200, body: { bookings, pagination: pageOf(bookings, page, 20, 45) } };
      },
    });
    const { user } = renderWithProviders(<AdminBookingsPage />);
    const pagination = await screen.findByRole('navigation', { name: 'Pagination' });

    expect(within(pagination).getByText('Page 1 of 3')).toBeInTheDocument();
    await user.click(within(pagination).getByRole('button', { name: 'Next' }));

    expect(await screen.findByRole('row', { name: /Show 2/ })).toBeInTheDocument();
    expect(lastParams(calls).page).toBe('2');
  });
});

describe('AdminBookingsPage: tiers', () => {
  it('shows which ticket type was booked', async () => {
    const bookings = [adminBookingFixture({ tier: { id: 'tier-vip', name: 'VIP' } }, { name: 'Arena Show' })];
    mockApi({ 'GET /api/bookings': { status: 200, body: { bookings, pagination: pageOf(bookings, 1, 20) } } });

    renderWithProviders(<AdminBookingsPage />);

    expect(await screen.findByRole('row', { name: /Arena Show/ })).toHaveTextContent('VIP');
  });
});
