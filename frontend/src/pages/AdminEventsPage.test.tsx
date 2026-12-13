import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { AdminEventsPage } from './AdminEventsPage';
import { mockApi, pending, type MockRequest, type MockResponse } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { daysFromNow, eventFixture, pageOf, tieredEventFixture } from '../test/fixtures';

type EventDto = ReturnType<typeof eventFixture>;

/**
 * A small in-memory events API, so the page's reload after each change shows real results.
 * `overrides` replaces individual routes (e.g. to return an error).
 */
function fakeEventsApi(initial: EventDto[], overrides: Record<string, MockResponse | ((req: MockRequest) => MockResponse)> = {}) {
  let events = [...initial];
  const routes: Record<string, MockResponse | ((req: MockRequest) => MockResponse)> = {
    'GET /api/events': () => ({ status: 200, body: { events, pagination: pageOf(events, 1, 20) } }),
    'POST /api/events': (req) => {
      const created = eventFixture({ id: 'e-new', ...(req.body as object) });
      events = [...events, created];
      return { status: 201, body: { event: created } };
    },
  };
  for (const event of initial) {
    routes[`PATCH /api/events/${event.id}`] = (req) => {
      events = events.map((e) => (e.id === event.id ? { ...e, ...(req.body as object) } : e));
      return { status: 200, body: { event: events.find((e) => e.id === event.id) } };
    };
    routes[`DELETE /api/events/${event.id}`] = () => {
      events = events.filter((e) => e.id !== event.id);
      return { status: 204 };
    };
    routes[`POST /api/events/${event.id}/seats`] = (req) => {
      const { seats } = req.body as { seats: number };
      events = events.map((e) => (e.id === event.id ? { ...e, seatsAvailable: e.seatsAvailable + seats } : e));
      return { status: 200, body: { event: events.find((e) => e.id === event.id) } };
    };
  }
  return mockApi({ ...routes, ...overrides });
}

const rockNight = () => eventFixture({ id: 'e-1', eventCode: 'ROCK-1', name: 'Rock Night', venue: 'Arena Hall', ticketPrice: 499, seatsAvailable: 40 });

function row(name: string) {
  return screen.getByRole('row', { name: new RegExp(name) });
}

/** The text in the "Seats" column of an event's row, found by its header, not by searching the row. */
function seatsIn(rowName: string): string | null {
  const column = screen.getAllByRole('columnheader').findIndex((h) => h.textContent === 'Seats');
  return within(row(rowName)).getAllByRole('cell')[column].textContent;
}

function lastCall(calls: MockRequest[], method: string) {
  return calls.filter((c) => c.method === method).at(-1);
}

describe('AdminEventsPage', () => {
  describe('events table', () => {
    it('shows a loading state', () => {
      mockApi({ 'GET /api/events': () => pending() });

      renderWithProviders(<AdminEventsPage />);

      expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
    });

    it('shows an error when events cannot be loaded', async () => {
      mockApi({ 'GET /api/events': { status: 500, body: { message: 'Internal server error' } } });

      renderWithProviders(<AdminEventsPage />);

      expect(await screen.findByRole('alert')).toHaveTextContent(/could not load events/i);
    });

    it('lists events with code, name, venue, price and seats, 20 per page', async () => {
      const { calls } = fakeEventsApi([rockNight()]);

      renderWithProviders(<AdminEventsPage />);

      const rockRow = await screen.findByRole('row', { name: /Rock Night/ });
      expect(rockRow).toHaveTextContent('ROCK-1');
      expect(rockRow).toHaveTextContent('Arena Hall');
      expect(rockRow).toHaveTextContent('₹499.00');
      expect(seatsIn('Rock Night')).toBe('40');
      expect(calls[0].path).toBe('/api/events?page=1&pageSize=20');
    });

    it('shows a message when there are no events', async () => {
      fakeEventsApi([]);

      renderWithProviders(<AdminEventsPage />);

      expect(await screen.findByText('No upcoming events. Create one to get started.')).toBeInTheDocument();
    });
  });

  describe('creating an event', () => {
    async function openCreateForm() {
      const utils = renderWithProviders(<AdminEventsPage />);
      await utils.user.click(await screen.findByRole('button', { name: 'New event' }));
      return utils;
    }

    it('creates an event with numbers as numbers and an ISO date, then shows it in the table', async () => {
      const { calls } = fakeEventsApi([]);
      const { user } = await openCreateForm();

      await user.type(screen.getByLabelText('Event code'), 'JAZZ-1');
      await user.type(screen.getByLabelText('Name'), 'Jazz Evening');
      await user.type(screen.getByLabelText('Venue'), 'Blue Room');
      await user.selectOptions(screen.getByLabelText('Category'), 'Concert');
      await user.type(screen.getByLabelText('Starts at'), '2027-03-01T18:30');
      await user.type(screen.getByLabelText('Ticket price'), '299.5');
      await user.type(screen.getByLabelText('Seats'), '80');
      await user.click(screen.getByRole('button', { name: 'Create event' }));

      expect(await screen.findByRole('row', { name: /Jazz Evening/ })).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Event created.');
      expect(lastCall(calls, 'POST')?.body).toEqual({
        eventCode: 'JAZZ-1',
        name: 'Jazz Evening',
        venue: 'Blue Room',
        category: 'CONCERT',
        startsAt: new Date('2027-03-01T18:30').toISOString(),
        tiers: [{ name: 'General', price: 299.5, seatsAvailable: 80 }],
      });
    });

    it('checks required fields before sending anything', async () => {
      const { calls } = fakeEventsApi([]);
      const { user } = await openCreateForm();

      await user.click(screen.getByRole('button', { name: 'Create event' }));

      for (const message of [
        'Event code is required',
        'Name is required',
        'Venue is required',
        'Choose a category',
        'Choose a date and time',
        'Enter a price',
        'Enter the number of seats',
      ]) {
        expect(await screen.findByText(message)).toBeInTheDocument();
      }
      expect(lastCall(calls, 'POST')).toBeUndefined();
    });

    it.each([
      ['Ticket price', '-1', 'Price must be 0 or more'],
      ['Seats', '-5', 'Seats must be a whole number, 0 or more'],
      ['Seats', '2.5', 'Seats must be a whole number, 0 or more'],
    ])('rejects %s = %s', async (label, value, message) => {
      fakeEventsApi([]);
      const { user } = await openCreateForm();

      await user.type(screen.getByLabelText(label), value);
      await user.click(screen.getByRole('button', { name: 'Create event' }));

      expect(await screen.findByText(message)).toBeInTheDocument();
    });

    it('shows the server message for a duplicate event code and keeps the form open', async () => {
      fakeEventsApi([], {
        'POST /api/events': { status: 409, body: { message: 'An event with this event code already exists' } },
      });
      const { user } = await openCreateForm();

      await user.type(screen.getByLabelText('Event code'), 'ROCK-1');
      await user.type(screen.getByLabelText('Name'), 'Rock Night');
      await user.type(screen.getByLabelText('Venue'), 'Arena Hall');
      await user.selectOptions(screen.getByLabelText('Category'), 'Concert');
      await user.type(screen.getByLabelText('Starts at'), '2027-03-01T18:30');
      await user.type(screen.getByLabelText('Ticket price'), '499');
      await user.type(screen.getByLabelText('Seats'), '40');
      await user.click(screen.getByRole('button', { name: 'Create event' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('An event with this event code already exists');
      expect(screen.getByLabelText('Event code')).toHaveValue('ROCK-1');
    });

    it('can be cancelled without sending anything', async () => {
      const { calls } = fakeEventsApi([]);
      const { user } = await openCreateForm();

      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByLabelText('Event code')).not.toBeInTheDocument();
      expect(lastCall(calls, 'POST')).toBeUndefined();
    });
  });

  describe('editing an event', () => {
    it('opens a filled-in form without a seats field, and saves only editable fields', async () => {
      const { calls } = fakeEventsApi([rockNight()]);
      const { user } = renderWithProviders(<AdminEventsPage />);

      await user.click(within(await screen.findByRole('row', { name: /Rock Night/ })).getByRole('button', { name: 'Edit Rock Night' }));

      expect(screen.getByRole('heading', { name: 'Edit Rock Night' })).toBeInTheDocument();
      expect(screen.getByLabelText('Name')).toHaveValue('Rock Night');
      expect(screen.queryByLabelText('Seats')).not.toBeInTheDocument();

      await user.clear(screen.getByLabelText('Name'));
      await user.type(screen.getByLabelText('Name'), 'Rock Night Live');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(await screen.findByRole('row', { name: /Rock Night Live/ })).toBeInTheDocument();
      const patch = lastCall(calls, 'PATCH');
      expect(patch?.path).toBe('/api/events/e-1');
      expect(patch?.body).toMatchObject({
        eventCode: 'ROCK-1',
        name: 'Rock Night Live',
        tiers: [{ id: expect.any(String), name: 'General', price: 499 }],
      });
      expect(patch?.body).not.toHaveProperty('seatsAvailable');
    });
  });

  describe('deleting an event', () => {
    it('asks for confirmation, then removes the event', async () => {
      const { calls } = fakeEventsApi([rockNight()]);
      const { user } = renderWithProviders(<AdminEventsPage />);

      await user.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
      expect(screen.getByText('Delete this event? This cannot be undone.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Yes, delete' }));

      expect(await screen.findByText('No upcoming events. Create one to get started.')).toBeInTheDocument();
      expect(lastCall(calls, 'DELETE')?.path).toBe('/api/events/e-1');
    });

    it('sends nothing if the admin changes their mind', async () => {
      const { calls } = fakeEventsApi([rockNight()]);
      const { user } = renderWithProviders(<AdminEventsPage />);

      await user.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
      await user.click(screen.getByRole('button', { name: 'Keep event' }));

      expect(row('Rock Night')).toBeInTheDocument();
      expect(lastCall(calls, 'DELETE')).toBeUndefined();
    });

    it('shows the server message when the event has confirmed bookings', async () => {
      fakeEventsApi([rockNight()], {
        'DELETE /api/events/e-1': { status: 409, body: { message: 'Cannot delete an event that has confirmed bookings' } },
      });
      const { user } = renderWithProviders(<AdminEventsPage />);

      await user.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
      await user.click(screen.getByRole('button', { name: 'Yes, delete' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Cannot delete an event that has confirmed bookings');
      expect(row('Rock Night')).toBeInTheDocument();
    });
  });

  describe('adding seats', () => {
    it('adds seats (sent as a number) and shows the new total', async () => {
      const { calls } = fakeEventsApi([rockNight()]);
      const { user } = renderWithProviders(<AdminEventsPage />);

      await user.click(await screen.findByRole('button', { name: 'Add seats to Rock Night' }));
      await user.type(screen.getByLabelText('Seats to add'), '5');
      await user.click(screen.getByRole('button', { name: 'Add' }));

      await waitFor(() => expect(seatsIn('Rock Night')).toBe('45'));
      expect(lastCall(calls, 'POST')?.body).toEqual({ seats: 5 });
    });

    it.each(['0', '2.5', '-3'])('rejects %s before sending anything', async (value) => {
      const { calls } = fakeEventsApi([rockNight()]);
      const { user } = renderWithProviders(<AdminEventsPage />);

      await user.click(await screen.findByRole('button', { name: 'Add seats to Rock Night' }));
      await user.type(screen.getByLabelText('Seats to add'), value);
      await user.click(screen.getByRole('button', { name: 'Add' }));

      expect(await screen.findByText('Enter a whole number of 1 or more')).toBeInTheDocument();
      expect(lastCall(calls, 'POST')).toBeUndefined();
    });
  });
});

describe('AdminEventsPage: past events', () => {
  function mockUpcomingAndPast(past: EventDto[]) {
    const upcoming = [rockNight()];
    return mockApi({
      'GET /api/events': (req) => {
        const isPast = new URL(req.path, 'http://localhost').searchParams.get('period') === 'past';
        const events = isPast ? past : upcoming;
        return { status: 200, body: { events, pagination: pageOf(events, 1, 20) } };
      },
    });
  }

  it('shows upcoming events by default, with the toggle on "Upcoming"', async () => {
    mockUpcomingAndPast([]);

    renderWithProviders(<AdminEventsPage />);

    expect(await screen.findByRole('row', { name: /Rock Night/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upcoming' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Past' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('switches to past events, asking for period=past from page 1', async () => {
    const { calls } = mockUpcomingAndPast([
      eventFixture({ id: 'p-1', name: 'Old Jazz Evening', startsAt: daysFromNow(-3) }),
    ]);
    const { user } = renderWithProviders(<AdminEventsPage />);
    await screen.findByRole('row', { name: /Rock Night/ });

    await user.click(screen.getByRole('button', { name: 'Past' }));

    expect(await screen.findByRole('row', { name: /Old Jazz Evening/ })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Rock Night/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Past' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls.at(-1)?.path).toBe('/api/events?period=past&page=1&pageSize=20');
  });

  it('does not offer adding seats to a past event', async () => {
    mockUpcomingAndPast([eventFixture({ id: 'p-1', name: 'Old Jazz Evening', startsAt: daysFromNow(-3) })]);
    const { user } = renderWithProviders(<AdminEventsPage />);
    await screen.findByRole('row', { name: /Rock Night/ });

    await user.click(screen.getByRole('button', { name: 'Past' }));
    const pastRow = await screen.findByRole('row', { name: /Old Jazz Evening/ });

    expect(within(pastRow).getByRole('button', { name: 'Edit Old Jazz Evening' })).toBeInTheDocument();
    expect(within(pastRow).queryByRole('button', { name: /add seats/i })).not.toBeInTheDocument();
  });

  it('says when there are no past events', async () => {
    mockUpcomingAndPast([]);
    const { user } = renderWithProviders(<AdminEventsPage />);
    await screen.findByRole('row', { name: /Rock Night/ });

    await user.click(screen.getByRole('button', { name: 'Past' }));

    expect(await screen.findByText('No past events.')).toBeInTheDocument();
  });
});

describe('AdminEventsPage: event images', () => {
  const IMAGE = 'https://images.example.com/jazz.jpg';

  async function fillNewEvent(user: ReturnType<typeof renderWithProviders>['user']) {
    await user.click(await screen.findByRole('button', { name: 'New event' }));
    await user.type(screen.getByLabelText('Event code'), 'JAZZ-1');
    await user.type(screen.getByLabelText('Name'), 'Jazz Evening');
    await user.type(screen.getByLabelText('Venue'), 'Blue Room');
    await user.selectOptions(screen.getByLabelText('Category'), 'Concert');
    await user.type(screen.getByLabelText('Starts at'), '2027-03-01T18:30');
    await user.type(screen.getByLabelText('Ticket price'), '299.5');
    await user.type(screen.getByLabelText('Seats'), '80');
  }

  it('sends the image URL when one is given, and previews it', async () => {
    const { calls } = fakeEventsApi([]);
    const { user } = renderWithProviders(<AdminEventsPage />);
    await fillNewEvent(user);

    await user.type(screen.getByLabelText('Image URL (optional)'), IMAGE);

    expect(screen.getByRole('img', { name: 'Image preview' })).toHaveAttribute('src', IMAGE);
    await user.click(screen.getByRole('button', { name: 'Create event' }));
    await screen.findByRole('row', { name: /Jazz Evening/ });
    expect(lastCall(calls, 'POST')?.body).toMatchObject({ imageUrl: IMAGE });
  });

  it('leaves imageUrl out when the field is empty', async () => {
    const { calls } = fakeEventsApi([]);
    const { user } = renderWithProviders(<AdminEventsPage />);
    await fillNewEvent(user);

    await user.click(screen.getByRole('button', { name: 'Create event' }));

    await screen.findByRole('row', { name: /Jazz Evening/ });
    expect(lastCall(calls, 'POST')?.body).not.toHaveProperty('imageUrl');
  });

  it.each(['http://images.example.com/jazz.jpg', 'not a link'])('rejects %s before sending anything', async (value) => {
    const { calls } = fakeEventsApi([]);
    const { user } = renderWithProviders(<AdminEventsPage />);
    await fillNewEvent(user);

    await user.type(screen.getByLabelText('Image URL (optional)'), value);
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Image URL must be an https:// link')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Image preview' })).not.toBeInTheDocument();
    expect(lastCall(calls, 'POST')).toBeUndefined();
  });

  it('removes the image when the field is cleared on edit (sends null)', async () => {
    const { calls } = fakeEventsApi([{ ...rockNight(), imageUrl: IMAGE }]);
    const { user } = renderWithProviders(<AdminEventsPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
    expect(screen.getByLabelText('Image URL (optional)')).toHaveValue(IMAGE);
    await user.clear(screen.getByLabelText('Image URL (optional)'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(lastCall(calls, 'PATCH')?.body).toMatchObject({ imageUrl: null }));
  });
});

describe('AdminEventsPage: tiers and descriptions', () => {
  async function openCreateForm() {
    const utils = renderWithProviders(<AdminEventsPage />);
    await utils.user.click(await screen.findByRole('button', { name: 'New event' }));
    return utils;
  }

  async function fillEventDetails(user: ReturnType<typeof renderWithProviders>['user']) {
    await user.type(screen.getByLabelText('Event code'), 'ARENA-1');
    await user.type(screen.getByLabelText('Name'), 'Arena Show');
    await user.type(screen.getByLabelText('Venue'), 'Arena Hall');
    await user.selectOptions(screen.getByLabelText('Category'), 'Concert');
    await user.type(screen.getByLabelText('Starts at'), '2027-03-01T18:30');
  }

  function tier(n: number) {
    return within(screen.getByRole('group', { name: `Tier ${n}` }));
  }

  it('starts with one "General" tier and can add more; sends them in order with their perks', async () => {
    const { calls } = fakeEventsApi([]);
    const { user } = await openCreateForm();
    await fillEventDetails(user);

    expect(tier(1).getByLabelText('Tier name')).toHaveValue('General');
    await user.clear(tier(1).getByLabelText('Tier name'));
    await user.type(tier(1).getByLabelText('Tier name'), 'Basic');
    await user.type(tier(1).getByLabelText('Ticket price'), '499');
    await user.type(tier(1).getByLabelText('Seats'), '100');
    await user.click(screen.getByRole('button', { name: 'Add tier' }));
    await user.type(tier(2).getByLabelText('Tier name'), 'VIP');
    await user.type(tier(2).getByLabelText('Ticket price'), '2499');
    await user.type(tier(2).getByLabelText('Seats'), '10');
    await user.type(tier(2).getByLabelText('Perks (optional)'), 'Front row');
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    await screen.findByRole('row', { name: /Arena Show/ });
    expect(lastCall(calls, 'POST')?.body).toMatchObject({
      tiers: [
        { name: 'Basic', price: 499, seatsAvailable: 100 },
        { name: 'VIP', price: 2499, seatsAvailable: 10, description: 'Front row' },
      ],
    });
  });

  it('removes a tier, but never the last one, and allows at most 5', async () => {
    fakeEventsApi([]);
    const { user } = await openCreateForm();

    expect(screen.queryByRole('button', { name: /Remove tier/ })).not.toBeInTheDocument();
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Add tier' }));
    expect(screen.getAllByRole('group', { name: /^Tier \d$/ })).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Add tier' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Remove tier 3' }));

    expect(screen.getAllByRole('group', { name: /^Tier \d$/ })).toHaveLength(4);
  });

  it('rejects two tiers with the same name before sending anything', async () => {
    const { calls } = fakeEventsApi([]);
    const { user } = await openCreateForm();
    await fillEventDetails(user);
    await user.type(tier(1).getByLabelText('Ticket price'), '499');
    await user.type(tier(1).getByLabelText('Seats'), '100');
    await user.click(screen.getByRole('button', { name: 'Add tier' }));
    await user.type(tier(2).getByLabelText('Tier name'), 'general');
    await user.type(tier(2).getByLabelText('Ticket price'), '999');
    await user.type(tier(2).getByLabelText('Seats'), '10');

    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Each tier needs a different name')).toBeInTheDocument();
    expect(lastCall(calls, 'POST')).toBeUndefined();
  });

  it('sends a description when one is written, and leaves it out otherwise', async () => {
    const { calls } = fakeEventsApi([]);
    const { user } = await openCreateForm();
    await fillEventDetails(user);
    await user.type(tier(1).getByLabelText('Ticket price'), '499');
    await user.type(tier(1).getByLabelText('Seats'), '100');
    await user.type(screen.getByLabelText('Description (optional)'), 'Two hours of live music.');

    await user.click(screen.getByRole('button', { name: 'Create event' }));

    await screen.findByRole('row', { name: /Arena Show/ });
    expect(lastCall(calls, 'POST')?.body).toMatchObject({ description: 'Two hours of live music.' });
  });

  it('on edit: shows existing tiers without seats, adds a new one, and clears the description (null)', async () => {
    const event = tieredEventFixture({ id: 'e-1', name: 'Arena Show', description: 'Old text' });
    const { calls } = fakeEventsApi([event]);
    const { user } = renderWithProviders(<AdminEventsPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit Arena Show' }));
    expect(tier(3).getByLabelText('Tier name')).toHaveValue('VIP');
    expect(tier(3).queryByLabelText('Seats')).not.toBeInTheDocument();
    await user.clear(tier(1).getByLabelText('Ticket price'));
    await user.type(tier(1).getByLabelText('Ticket price'), '599');
    await user.click(screen.getByRole('button', { name: 'Add tier' }));
    await user.type(tier(4).getByLabelText('Tier name'), 'Student');
    await user.type(tier(4).getByLabelText('Ticket price'), '299');
    await user.type(tier(4).getByLabelText('Seats'), '20');
    await user.clear(screen.getByLabelText('Description (optional)'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(lastCall(calls, 'PATCH')).toBeDefined());
    const body = lastCall(calls, 'PATCH')!.body as { tiers: unknown[]; description: unknown };
    expect(body.description).toBeNull();
    expect(body.tiers).toEqual([
      { id: 'tier-basic', name: 'Basic', price: 599, description: null },
      { id: 'tier-advanced', name: 'Advanced', price: 999, description: 'Closer to the stage' },
      { id: 'tier-vip', name: 'VIP', price: 2499, description: 'Front row and lounge access' },
      { name: 'Student', price: 299, seatsAvailable: 20 },
    ]);
  });

  it('shows "From" the lowest price for events with several tiers', async () => {
    fakeEventsApi([tieredEventFixture({ id: 'e-1', name: 'Arena Show' })]);

    renderWithProviders(<AdminEventsPage />);

    expect(await screen.findByRole('row', { name: /Arena Show/ })).toHaveTextContent('From ₹499.00');
  });

  it('adds seats to a chosen tier when there are several', async () => {
    const { calls } = fakeEventsApi([tieredEventFixture({ id: 'e-1', name: 'Arena Show' })]);
    const { user } = renderWithProviders(<AdminEventsPage />);

    await user.click(await screen.findByRole('button', { name: 'Add seats to Arena Show' }));
    await user.selectOptions(screen.getByLabelText('Tier'), 'VIP');
    await user.type(screen.getByLabelText('Seats to add'), '5');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(lastCall(calls, 'POST')?.body).toEqual({ seats: 5, tierId: 'tier-vip' }));
  });
});
