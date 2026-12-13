import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { EventDetailPage } from './EventDetailPage';
import { mockApi, pending, type MockResponse } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { daysFromNow, eventFixture, jane, tieredEventFixture } from '../test/fixtures';

type EventDto = ReturnType<typeof eventFixture>;

function LoginProbe() {
  const from = (useLocation().state as { from?: { pathname: string } } | null)?.from?.pathname;
  return <h1>Login page (from {from ?? 'nowhere'})</h1>;
}

function renderDetail({ id = 'e-1', loggedIn = true } = {}) {
  return renderWithProviders(
    <Routes>
      <Route path="/events/:id" element={<EventDetailPage />} />
      <Route path="/" element={<h1>Events page</h1>} />
      <Route path="/login" element={<LoginProbe />} />
      <Route path="/bookings" element={<h1>My bookings page</h1>} />
    </Routes>,
    { route: `/events/${id}`, token: loggedIn ? 'saved-token' : undefined },
  );
}

/** Mocks the event (and the logged-in user). Extra routes are merged in. */
function mockEvent(event: EventDto, extra: Record<string, MockResponse | (() => MockResponse)> = {}) {
  return mockApi({
    'GET /api/auth/me': { status: 200, body: { user: jane } },
    [`GET /api/events/${event.id}`]: { status: 200, body: { event } },
    ...extra,
  });
}

describe('EventDetailPage', () => {
  describe('loading the event', () => {
    it('shows a loading state', () => {
      mockApi({ 'GET /api/events/e-1': () => pending() });

      renderDetail({ loggedIn: false });

      expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
    });

    it('shows "Event not found" with a way back for a missing event', async () => {
      mockApi({ 'GET /api/events/missing': { status: 404, body: { message: 'Event not found' } } });

      renderDetail({ id: 'missing', loggedIn: false });

      expect(await screen.findByRole('heading', { name: 'Event not found' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /back to events/i })).toHaveAttribute('href', '/');
    });

    it('shows an error for other failures', async () => {
      mockApi({ 'GET /api/events/e-1': { status: 500, body: { message: 'Internal server error' } } });

      renderDetail({ loggedIn: false });

      expect(await screen.findByRole('alert')).toHaveTextContent(/could not load this event/i);
    });

    it('shows the event details', async () => {
      mockEvent(
        eventFixture({
          id: 'e-1',
          name: 'Rock Night',
          venue: 'Arena Hall',
          category: 'CONCERT',
          ticketPrice: 499,
          seatsAvailable: 40,
        }),
      );

      renderDetail();

      expect(await screen.findByRole('heading', { level: 1, name: 'Rock Night' })).toBeInTheDocument();
      const main = screen.getByRole('main');
      expect(main).toHaveTextContent('Concert');
      expect(main).toHaveTextContent('Arena Hall');
      expect(main).toHaveTextContent('₹499.00');
      expect(main).toHaveTextContent('40 seats left');
    });
  });

  describe('booking form', () => {
    it('shows a live total as the ticket count changes', async () => {
      mockEvent(eventFixture({ id: 'e-1', ticketPrice: 499 }));
      const { user } = renderDetail();

      const tickets = await screen.findByLabelText('Tickets');
      expect(tickets).toHaveValue(1);
      expect(screen.getByText('Total: ₹499.00')).toBeInTheDocument();

      await user.clear(tickets);
      await user.type(tickets, '3');

      expect(screen.getByText('Total: ₹1,497.00')).toBeInTheDocument();
    });

    it.each([
      ['0', 'Book at least 1 ticket'],
      ['2.5', 'Enter a whole number of tickets'],
      ['6', 'Only 5 seats left'],
    ])('rejects %s tickets before sending anything', async (value, message) => {
      const { calls } = mockEvent(eventFixture({ id: 'e-1', seatsAvailable: 5 }));
      const { user } = renderDetail();

      const tickets = await screen.findByLabelText('Tickets');
      await user.clear(tickets);
      await user.type(tickets, value);
      await user.click(screen.getByRole('button', { name: 'Book tickets' }));

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
    });

    it('books, sends tickets as a number, confirms and refreshes the seat count', async () => {
      let event = eventFixture({ id: 'e-1', ticketPrice: 499, seatsAvailable: 40 });
      const { calls } = mockApi({
        'GET /api/auth/me': { status: 200, body: { user: jane } },
        'GET /api/events/e-1': () => ({ status: 200, body: { event } }),
        'POST /api/bookings': () => {
          event = { ...event, seatsAvailable: 38 };
          return {
            status: 201,
            body: { booking: { id: 'b-1', eventId: 'e-1', tickets: 2, totalPrice: 998, status: 'CONFIRMED' } },
          };
        },
      });
      const { user } = renderDetail();

      const tickets = await screen.findByLabelText('Tickets');
      await user.clear(tickets);
      await user.type(tickets, '2');
      await user.click(screen.getByRole('button', { name: 'Book tickets' }));

      expect(await screen.findByRole('status')).toHaveTextContent('Booked 2 tickets for ₹998.00.');
      expect(screen.getByRole('link', { name: 'View my bookings' })).toHaveAttribute('href', '/bookings');
      expect(await screen.findByText('38 seats left')).toBeInTheDocument();
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ eventId: 'e-1', tickets: 2 });
    });

    it('shows the server message when booking fails', async () => {
      mockEvent(eventFixture({ id: 'e-1' }), {
        'POST /api/bookings': { status: 400, body: { message: 'Not enough seats available' } },
      });
      const { user } = renderDetail();

      await user.click(await screen.findByRole('button', { name: 'Book tickets' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Not enough seats available');
    });

    it('disables the button while booking', async () => {
      mockEvent(eventFixture({ id: 'e-1' }), { 'POST /api/bookings': () => pending() as never });
      const { user } = renderDetail();

      await user.click(await screen.findByRole('button', { name: 'Book tickets' }));

      expect(await screen.findByRole('button', { name: /booking/i })).toBeDisabled();
    });
  });

  describe('when booking is not possible', () => {
    it('asks a logged-out visitor to log in, and brings them back afterwards', async () => {
      mockApi({ 'GET /api/events/e-1': { status: 200, body: { event: eventFixture({ id: 'e-1' }) } } });
      const { user } = renderDetail({ loggedIn: false });

      await user.click(await screen.findByRole('link', { name: 'Log in to book' }));

      expect(await screen.findByRole('heading', { name: 'Login page (from /events/e-1)' })).toBeInTheDocument();
    });

    it('shows "Sold out" and no form when there are no seats left', async () => {
      mockEvent(eventFixture({ id: 'e-1', seatsAvailable: 0 }));

      renderDetail();

      expect(await screen.findByText('Sold out')).toBeInTheDocument();
      expect(screen.queryByLabelText('Tickets')).not.toBeInTheDocument();
    });

    it('explains that an event that has started can no longer be booked', async () => {
      mockEvent(eventFixture({ id: 'e-1', startsAt: daysFromNow(-1) }));

      renderDetail();

      expect(await screen.findByText('This event has already started.')).toBeInTheDocument();
      expect(screen.queryByLabelText('Tickets')).not.toBeInTheDocument();
    });
  });
});

describe('EventDetailPage: ticket stepper', () => {
  it('adds and removes tickets with the buttons, and the total follows', async () => {
    mockEvent(eventFixture({ id: 'e-1', ticketPrice: 499, seatsAvailable: 5 }));
    const { user } = renderDetail();

    const tickets = await screen.findByLabelText('Tickets');
    await user.click(screen.getByRole('button', { name: 'Add a ticket' }));
    await user.click(screen.getByRole('button', { name: 'Add a ticket' }));

    expect(tickets).toHaveValue(3);
    expect(screen.getByText('Total: ₹1,497.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove a ticket' }));

    expect(tickets).toHaveValue(2);
  });

  it('stops at 1 ticket and at the seats left', async () => {
    mockEvent(eventFixture({ id: 'e-1', seatsAvailable: 2 }));
    const { user } = renderDetail();

    const tickets = await screen.findByLabelText('Tickets');
    expect(screen.getByRole('button', { name: 'Remove a ticket' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Add a ticket' }));

    expect(tickets).toHaveValue(2);
    expect(screen.getByRole('button', { name: 'Add a ticket' })).toBeDisabled();
  });

  it('the buttons never submit the booking', async () => {
    const { calls } = mockEvent(eventFixture({ id: 'e-1' }));
    const { user } = renderDetail();

    await user.click(await screen.findByRole('button', { name: 'Add a ticket' }));

    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });
});

describe('EventDetailPage: countdown and image', () => {
  const HOUR = 60 * 60 * 1000;

  it('counts down to the start', async () => {
    const startsAt = new Date(Date.now() + (3 * 24 + 5) * HOUR + 10 * 60 * 1000).toISOString();
    mockEvent(eventFixture({ id: 'e-1', startsAt }));

    renderDetail();

    expect(await screen.findByRole('timer')).toHaveTextContent('Starts in 3 days, 5 hours');
  });

  it('shows no countdown once the event has started', async () => {
    mockEvent(eventFixture({ id: 'e-1', startsAt: daysFromNow(-1) }));

    renderDetail();

    await screen.findByText('This event has already started.');
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });

  it("shows the event's image", async () => {
    mockEvent(eventFixture({ id: 'e-1', imageUrl: 'https://images.example.com/rock.jpg' }));

    renderDetail();

    await screen.findByRole('heading', { level: 1, name: 'Rock Night' });
    expect(screen.getByRole('main').querySelector('img')).toHaveAttribute('src', 'https://images.example.com/rock.jpg');
  });

  it('draws the category poster when there is no image', async () => {
    mockEvent(eventFixture({ id: 'e-1', imageUrl: null, category: 'SPORTS' }));

    renderDetail();

    await screen.findByRole('heading', { level: 1, name: 'Rock Night' });
    expect(screen.getByTestId('event-poster')).toHaveAttribute('data-category', 'SPORTS');
  });
});

describe('EventDetailPage: description', () => {
  it('shows the description when there is one', async () => {
    mockEvent(eventFixture({ id: 'e-1', description: 'Two hours of live jazz under the stars.' }));

    renderDetail();

    expect(await screen.findByText('Two hours of live jazz under the stars.')).toBeInTheDocument();
  });
});

describe('EventDetailPage: ticket tiers', () => {
  function picker() {
    return screen.getByRole('radiogroup', { name: 'Ticket type' });
  }

  it('has no tier picker when there is only one tier', async () => {
    mockEvent(eventFixture({ id: 'e-1' }));

    renderDetail();

    await screen.findByLabelText('Tickets');
    expect(screen.queryByRole('radiogroup', { name: 'Ticket type' })).not.toBeInTheDocument();
  });

  it('lists every tier with its price, perks and seats, the first one picked', async () => {
    mockEvent(tieredEventFixture({ id: 'e-1' }));

    renderDetail();

    await screen.findByRole('radiogroup', { name: 'Ticket type' });
    const radios = within(picker()).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(within(picker()).getByRole('radio', { name: /Basic/ })).toBeChecked();
    expect(picker()).toHaveTextContent('Advanced');
    expect(picker()).toHaveTextContent('₹999.00');
    expect(picker()).toHaveTextContent('Closer to the stage');
    expect(picker()).toHaveTextContent('2 seats left');
    // In the booking panel and in the Price detail.
    expect(screen.getAllByText('From ₹499.00')).toHaveLength(2);
  });

  it("charges the picked tier's price and sends its id", async () => {
    const { calls } = mockEvent(tieredEventFixture({ id: 'e-1' }), {
      'POST /api/bookings': {
        status: 201,
        body: { booking: { id: 'b-1', eventId: 'e-1', tierId: 'tier-advanced', tickets: 2, totalPrice: 1998, status: 'CONFIRMED' } },
      },
    });
    const { user } = renderDetail();

    await user.click(await screen.findByRole('radio', { name: /Advanced/ }));
    await user.click(screen.getByRole('button', { name: 'Add a ticket' }));

    expect(screen.getByText('Total: ₹1,998.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Book tickets' }));
    await screen.findByRole('status');
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ eventId: 'e-1', tierId: 'tier-advanced', tickets: 2 });
  });

  it("limits tickets to the picked tier's seats", async () => {
    mockEvent(tieredEventFixture({ id: 'e-1' }));
    const { user } = renderDetail();

    const tickets = await screen.findByLabelText('Tickets');
    await user.clear(tickets);
    await user.type(tickets, '3');
    await user.click(screen.getByRole('radio', { name: /VIP/ }));

    // VIP has 2 seats: the count comes down to fit.
    expect(tickets).toHaveValue(2);
    expect(screen.getByRole('button', { name: 'Add a ticket' })).toBeDisabled();
  });

  it('cannot pick a sold-out tier', async () => {
    const event = tieredEventFixture({ id: 'e-1' });
    event.tiers[2] = { ...event.tiers[2], seatsAvailable: 0 };
    mockEvent(event);

    renderDetail();

    const vip = await screen.findByRole('radio', { name: /VIP/ });
    expect(vip).toBeDisabled();
    expect(picker()).toHaveTextContent('Sold out');
  });
});
