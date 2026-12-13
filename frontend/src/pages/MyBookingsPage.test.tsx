import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { MyBookingsPage } from './MyBookingsPage';
import { mockApi, pending } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { bookingFixture, daysFromNow } from '../test/fixtures';

type Booking = ReturnType<typeof bookingFixture>;

function mockMyBookings(bookings: Booking[]) {
  return mockApi({ 'GET /api/bookings/me': { status: 200, body: { bookings } } });
}

function section(name: string) {
  return screen.getByRole('region', { name });
}

describe('MyBookingsPage (user dashboard)', () => {
  it('shows a loading state while bookings load', () => {
    mockApi({ 'GET /api/bookings/me': () => pending() });

    renderWithProviders(<MyBookingsPage />);

    expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
  });

  it('shows an error when bookings cannot be loaded', async () => {
    mockApi({ 'GET /api/bookings/me': { status: 500, body: { message: 'Internal server error' } } });

    renderWithProviders(<MyBookingsPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load your bookings/i);
  });

  it('shows an empty state with a link to browse events', async () => {
    mockMyBookings([]);

    renderWithProviders(<MyBookingsPage />);

    expect(await screen.findByText("You haven't booked any events yet.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/');
  });

  it('groups bookings into upcoming, past and cancelled', async () => {
    mockMyBookings([
      bookingFixture({}, { name: 'Rock Night', startsAt: daysFromNow(10) }),
      bookingFixture({}, { name: 'Old Jazz Evening', startsAt: daysFromNow(-5) }),
      bookingFixture({ status: 'CANCELLED', cancelledAt: daysFromNow(-1) }, { name: 'Skipped Comedy Show' }),
    ]);

    renderWithProviders(<MyBookingsPage />);

    expect(await screen.findByRole('region', { name: 'Upcoming' })).toHaveTextContent('Rock Night');
    expect(section('Past')).toHaveTextContent('Old Jazz Evening');
    expect(section('Cancelled')).toHaveTextContent('Skipped Comedy Show');
    expect(section('Upcoming')).not.toHaveTextContent('Old Jazz Evening');
    expect(section('Upcoming')).not.toHaveTextContent('Skipped Comedy Show');
  });

  it('lists upcoming bookings soonest first', async () => {
    mockMyBookings([
      bookingFixture({}, { name: 'Later Show', startsAt: daysFromNow(30) }),
      bookingFixture({}, { name: 'Soonest Show', startsAt: daysFromNow(2) }),
      bookingFixture({}, { name: 'Middle Show', startsAt: daysFromNow(10) }),
    ]);

    renderWithProviders(<MyBookingsPage />);

    const upcoming = await screen.findByRole('region', { name: 'Upcoming' });
    const names = within(upcoming)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(names).toEqual(['Soonest Show', 'Middle Show', 'Later Show']);
  });

  it('does not show sections that have no bookings', async () => {
    mockMyBookings([bookingFixture({}, { startsAt: daysFromNow(10) })]);

    renderWithProviders(<MyBookingsPage />);

    await screen.findByRole('region', { name: 'Upcoming' });
    expect(screen.queryByRole('region', { name: 'Past' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Cancelled' })).not.toBeInTheDocument();
  });

  it('shows the venue, tickets, total and status of each booking', async () => {
    mockMyBookings([
      bookingFixture({ tickets: 3, totalPrice: 1499.97 }, { name: 'Rock Night', venue: 'Arena Hall' }),
    ]);

    renderWithProviders(<MyBookingsPage />);

    const card = (await screen.findByRole('heading', { name: 'Rock Night' })).closest('li')!;
    expect(card).toHaveTextContent('Arena Hall');
    expect(card).toHaveTextContent('3 tickets');
    expect(card).toHaveTextContent('₹1,499.97');
    expect(card).toHaveTextContent('Confirmed');
  });

  it('says how many upcoming bookings there are', async () => {
    mockMyBookings([
      bookingFixture({}, { startsAt: daysFromNow(5) }),
      bookingFixture({}, { startsAt: daysFromNow(6) }),
      bookingFixture({}, { startsAt: daysFromNow(-6) }),
    ]);

    renderWithProviders(<MyBookingsPage />);

    expect(await screen.findByText('You have 2 upcoming bookings.')).toBeInTheDocument();
  });

  it('only offers cancelling for upcoming bookings', async () => {
    mockMyBookings([
      bookingFixture({}, { name: 'Rock Night', startsAt: daysFromNow(10) }),
      bookingFixture({}, { name: 'Old Jazz Evening', startsAt: daysFromNow(-5) }),
      bookingFixture({ status: 'CANCELLED' }, { name: 'Skipped Comedy Show' }),
    ]);

    renderWithProviders(<MyBookingsPage />);

    const upcoming = await screen.findByRole('region', { name: 'Upcoming' });
    expect(within(upcoming).getByRole('button', { name: /cancel booking/i })).toBeInTheDocument();
    expect(within(section('Past')).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(within(section('Cancelled')).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('asks for confirmation, cancels, and moves the booking to Cancelled', async () => {
    let booking = bookingFixture({ id: 'b-42' }, { name: 'Rock Night', startsAt: daysFromNow(10) });
    const { calls } = mockApi({
      'GET /api/bookings/me': () => ({ status: 200, body: { bookings: [booking] } }),
      'PATCH /api/bookings/b-42/cancel': () => {
        booking = { ...booking, status: 'CANCELLED' as never, cancelledAt: new Date().toISOString() as never };
        return { status: 200, body: { booking } };
      },
    });
    const { user } = renderWithProviders(<MyBookingsPage />);

    await user.click(await screen.findByRole('button', { name: /cancel booking/i }));
    expect(screen.getByText('Cancel this booking? Your seats will be released.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    expect(await screen.findByRole('region', { name: 'Cancelled' })).toHaveTextContent('Rock Night');
    expect(screen.queryByRole('region', { name: 'Upcoming' })).not.toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PATCH' && c.path === '/api/bookings/b-42/cancel')).toBe(true);
  });

  it('does nothing if the user keeps the booking', async () => {
    const { calls } = mockMyBookings([bookingFixture({}, { startsAt: daysFromNow(10) })]);
    const { user } = renderWithProviders(<MyBookingsPage />);

    await user.click(await screen.findByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: 'Keep booking' }));

    expect(screen.getByRole('button', { name: /cancel booking/i })).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(0);
  });

  it('shows the server message when cancelling fails', async () => {
    mockApi({
      'GET /api/bookings/me': {
        status: 200,
        body: { bookings: [bookingFixture({ id: 'b-7' }, { startsAt: daysFromNow(10) })] },
      },
      'PATCH /api/bookings/b-7/cancel': {
        status: 400,
        body: { message: 'Bookings cannot be cancelled after the event has started' },
      },
    });
    const { user } = renderWithProviders(<MyBookingsPage />);

    await user.click(await screen.findByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bookings cannot be cancelled after the event has started',
    );
  });
});

describe('MyBookingsPage: tiers', () => {
  it('shows which ticket type was booked', async () => {
    mockMyBookings([bookingFixture({ tickets: 2, tier: { id: 'tier-vip', name: 'VIP' } }, { name: 'Arena Show' })]);

    renderWithProviders(<MyBookingsPage />);

    const card = (await screen.findByRole('heading', { name: 'Arena Show' })).closest('li')!;
    expect(card).toHaveTextContent('VIP');
  });
});
