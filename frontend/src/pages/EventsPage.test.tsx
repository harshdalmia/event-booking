import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { EventsPage } from './EventsPage';
import { mockApi, pending, type MockRequest } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { eventFixture, pageOf } from '../test/fixtures';

type EventDto = ReturnType<typeof eventFixture>;

/** Shows the current URL so tests can check that filters are kept in it. */
function UrlProbe() {
  const location = useLocation();
  return <p data-testid="url">{location.pathname + location.search}</p>;
}

function renderEvents(route = '/') {
  return renderWithProviders(
    <Routes>
      <Route
        path="/"
        element={
          <>
            <EventsPage />
            <UrlProbe />
          </>
        }
      />
    </Routes>,
    { route },
  );
}

/** Both list and search answer with the same events and pagination. */
function mockEvents(events: EventDto[], pagination = pageOf(events)) {
  const body = { events, pagination };
  return mockApi({
    'GET /api/events': { status: 200, body },
    'GET /api/events/search': { status: 200, body },
  });
}

/** Path and query params of the most recent request. */
function lastRequest(calls: MockRequest[]) {
  const url = new URL(calls.at(-1)!.path, 'http://localhost');
  return { pathname: url.pathname, params: Object.fromEntries(url.searchParams) };
}

describe('EventsPage', () => {
  describe('loading and states', () => {
    it('shows a loading state', () => {
      mockApi({ 'GET /api/events': () => pending() });

      renderEvents();

      expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
    });

    it('shows an error when events cannot be loaded', async () => {
      mockApi({ 'GET /api/events': { status: 500, body: { message: 'Internal server error' } } });

      renderEvents();

      expect(await screen.findByRole('alert')).toHaveTextContent(/could not load events/i);
    });

    it('shows a message when there are no events', async () => {
      mockEvents([]);

      renderEvents();

      expect(await screen.findByText('No events found.')).toBeInTheDocument();
    });

    it('asks for the first page of 12 events', async () => {
      const { calls } = mockEvents([eventFixture()]);

      renderEvents();

      await screen.findByRole('link', { name: 'Rock Night' });
      await waitFor(() => expect(lastRequest(calls)).toEqual({ pathname: '/api/events', params: { page: '1', pageSize: '12' } }));
    });
  });

  describe('event cards', () => {
    it('shows name (linking to the event), category, venue, price and seats left', async () => {
      mockEvents([
        eventFixture({ id: 'e-1', name: 'Rock Night', venue: 'Arena Hall', category: 'CONCERT', ticketPrice: 1499.5, seatsAvailable: 40 }),
      ]);

      renderEvents();

      const link = await screen.findByRole('link', { name: 'Rock Night' });
      expect(link).toHaveAttribute('href', '/events/e-1');
      const card = link.closest('li')!;
      expect(card).toHaveTextContent('Concert');
      expect(card).toHaveTextContent('Arena Hall');
      expect(card).toHaveTextContent('₹1,499.50');
      expect(card).toHaveTextContent('40 seats left');
    });

    it.each([
      [{ seatsAvailable: 1 }, '1 seat left'],
      [{ seatsAvailable: 0 }, 'Sold out'],
      [{ ticketPrice: 0 }, 'Free'],
    ])('shows %o as "%s"', async (overrides, text) => {
      mockEvents([eventFixture({ name: 'Special Show', ...overrides })]);

      renderEvents();

      const card = (await screen.findByRole('link', { name: 'Special Show' })).closest('li')!;
      expect(within(card).getByText(text)).toBeInTheDocument();
    });
  });

  describe('search and filters', () => {
    it('uses the search endpoint for text and keeps the search in the URL', async () => {
      const { calls } = mockEvents([eventFixture()]);
      const { user } = renderEvents();
      await screen.findByRole('link', { name: 'Rock Night' });

      await user.type(screen.getByLabelText('Search events'), 'rock');
      await user.click(screen.getByRole('button', { name: 'Search' }));

      await screen.findByText('/?q=rock', { selector: '[data-testid="url"]' });
      await waitFor(() => expect(lastRequest(calls)).toEqual({
        pathname: '/api/events/search',
        params: { q: 'rock', page: '1', pageSize: '12' },
      }));
    });

    it('sends category, date range and price range to the list endpoint', async () => {
      const { calls } = mockEvents([eventFixture()]);
      const { user } = renderEvents();
      await screen.findByRole('link', { name: 'Rock Night' });

      await user.selectOptions(screen.getByLabelText('Category'), 'Sports');
      await user.type(screen.getByLabelText('From'), '2027-01-01');
      await user.type(screen.getByLabelText('To'), '2027-01-31');
      await user.type(screen.getByLabelText('Min price'), '100');
      await user.type(screen.getByLabelText('Max price'), '500');
      await user.click(screen.getByRole('button', { name: 'Search' }));

      await screen.findByText(/category=SPORTS/, { selector: '[data-testid="url"]' });
      await waitFor(() => expect(lastRequest(calls)).toEqual({
        pathname: '/api/events',
        params: {
          category: 'SPORTS',
          from: '2027-01-01',
          to: '2027-01-31',
          minPrice: '100',
          maxPrice: '500',
          page: '1',
          pageSize: '12',
        },
      }));
    });

    it('reads filters from the URL on first load and fills in the form', async () => {
      const { calls } = mockEvents([eventFixture()]);

      renderEvents('/?q=jazz&category=CONCERT');

      await screen.findByRole('link', { name: 'Rock Night' });
      expect(screen.getByLabelText('Search events')).toHaveValue('jazz');
      expect(screen.getByLabelText('Category')).toHaveValue('CONCERT');
      await waitFor(() => expect(lastRequest(calls)).toEqual({
        pathname: '/api/events/search',
        params: { q: 'jazz', category: 'CONCERT', page: '1', pageSize: '12' },
      }));
    });

    it.each([
      ['a min price above the max price', { 'Min price': '500', 'Max price': '100' }, "Min price can't be more than max price"],
      ['a start date after the end date', { From: '2027-02-01', To: '2027-01-01' }, "Start date can't be after end date"],
    ])('rejects %s before sending anything', async (_label, fields, message) => {
      const { calls } = mockEvents([eventFixture()]);
      const { user } = renderEvents();
      await screen.findByRole('link', { name: 'Rock Night' });
      const requestsBefore = calls.length;

      for (const [label, value] of Object.entries(fields)) {
        await user.type(screen.getByLabelText(label), value);
      }
      await user.click(screen.getByRole('button', { name: 'Search' }));

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(calls).toHaveLength(requestsBefore);
    });

    it('clears all filters', async () => {
      const { calls } = mockEvents([eventFixture()]);
      const { user } = renderEvents('/?q=jazz&category=CONCERT&page=2');
      await screen.findByRole('link', { name: 'Rock Night' });

      await user.click(screen.getByRole('button', { name: 'Clear filters' }));

      await screen.findByText('/', { selector: '[data-testid="url"]' });
      expect(screen.getByLabelText('Search events')).toHaveValue('');
      expect(screen.getByLabelText('Category')).toHaveValue('');
      await waitFor(() => expect(lastRequest(calls)).toEqual({ pathname: '/api/events', params: { page: '1', pageSize: '12' } }));
    });
  });

  describe('pagination', () => {
    it('hides the pagination when everything fits on one page', async () => {
      mockEvents([eventFixture()]);

      renderEvents();

      await screen.findByRole('link', { name: 'Rock Night' });
      expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
    });

    it('moves between pages and shows where you are', async () => {
      const { calls } = mockApi({
        'GET /api/events': (req) => {
          const page = Number(new URL(req.path, 'http://localhost').searchParams.get('page'));
          const events = [eventFixture({ name: `Show on page ${page}` })];
          return { status: 200, body: { events, pagination: pageOf(events, page, 12, 30) } };
        },
      });
      const { user } = renderEvents();
      const pagination = await screen.findByRole('navigation', { name: 'Pagination' });

      expect(within(pagination).getByText('Page 1 of 3')).toBeInTheDocument();
      expect(within(pagination).getByRole('button', { name: 'Previous' })).toBeDisabled();

      await user.click(within(pagination).getByRole('button', { name: 'Next' }));
      expect(await screen.findByRole('link', { name: 'Show on page 2' })).toBeInTheDocument();
      await waitFor(() => expect(lastRequest(calls).params.page).toBe('2'));
      expect(screen.getByTestId('url')).toHaveTextContent('/?page=2');

      await user.click(screen.getByRole('button', { name: 'Next' }));
      await screen.findByRole('link', { name: 'Show on page 3' });
      expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    });

    it('goes back to page 1 for a new search', async () => {
      const { calls } = mockEvents([eventFixture()], pageOf([eventFixture()], 2, 12, 30));
      const { user } = renderEvents('/?page=2');
      await screen.findByRole('link', { name: 'Rock Night' });

      await user.type(screen.getByLabelText('Search events'), 'rock');
      await user.click(screen.getByRole('button', { name: 'Search' }));

      await screen.findByText('/?q=rock', { selector: '[data-testid="url"]' });
      await waitFor(() => expect(lastRequest(calls).params.page).toBe('1'));
    });
  });
});

describe('EventsPage: category chips', () => {
  function chips() {
    return within(screen.getByRole('group', { name: 'Browse by category' }));
  }

  it('offers every category plus "All", with "All" selected by default', async () => {
    mockEvents([eventFixture()]);

    renderEvents();
    await screen.findByRole('link', { name: 'Rock Night' });

    const names = chips()
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(names).toEqual(['All', 'Concert', 'Conference', 'Sports', 'Theatre']);
    expect(chips().getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(chips().getByRole('button', { name: 'Theatre' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('filters at once on click, keeps the search text and goes back to page 1', async () => {
    const { calls } = mockEvents([eventFixture()]);
    const { user } = renderEvents('/?q=rock&page=2');
    await screen.findByRole('link', { name: 'Rock Night' });

    await user.click(chips().getByRole('button', { name: 'Theatre' }));

    await screen.findByText('/?q=rock&category=THEATRE', { selector: '[data-testid="url"]' });
    await waitFor(() => expect(lastRequest(calls).params).toMatchObject({ q: 'rock', category: 'THEATRE', page: '1' }));
    expect(chips().getByRole('button', { name: 'Theatre' })).toHaveAttribute('aria-pressed', 'true');
    // The category box in the filter form follows the chip.
    expect(screen.getByLabelText('Category')).toHaveValue('THEATRE');
  });

  it('"All" removes the category filter', async () => {
    mockEvents([eventFixture()]);
    const { user } = renderEvents('/?category=SPORTS');
    await screen.findByRole('link', { name: 'Rock Night' });
    expect(chips().getByRole('button', { name: 'Sports' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(chips().getByRole('button', { name: 'All' }));

    await screen.findByText('/', { selector: '[data-testid="url"]' });
    expect(chips().getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  });
});
