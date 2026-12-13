import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { EventCard } from './EventCard';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import { eventFixture, tieredEventFixture } from '../test/fixtures';

function renderCard(overrides: Parameters<typeof eventFixture>[0] = {}) {
  mockApi({});
  const utils = renderWithProviders(
    <ul>
      <EventCard event={eventFixture({ name: 'Rock Night', ...overrides })} />
    </ul>,
  );
  const card = screen.getByRole('listitem');
  return { ...utils, card };
}

describe('EventCard', () => {
  it("shows the event's image when it has one", () => {
    const { card } = renderCard({ imageUrl: 'https://images.example.com/rock.jpg' });

    const img = card.querySelector('img');
    expect(img).toHaveAttribute('src', 'https://images.example.com/rock.jpg');
    // Decorative: the title already names the event.
    expect(img).toHaveAttribute('alt', '');
    expect(screen.queryByTestId('event-poster')).not.toBeInTheDocument();
  });

  it('draws a poster for the category when there is no image', () => {
    const { card } = renderCard({ imageUrl: null, category: 'THEATRE' });

    expect(card.querySelector('img')).toBeNull();
    expect(screen.getByTestId('event-poster')).toHaveAttribute('data-category', 'THEATRE');
  });

  it('falls back to the poster when the image fails to load', () => {
    const { card } = renderCard({ imageUrl: 'https://images.example.com/broken.jpg' });

    fireEvent.error(card.querySelector('img')!);

    expect(card.querySelector('img')).toBeNull();
    expect(screen.getByTestId('event-poster')).toBeInTheDocument();
  });

  it('links the title to the event page', () => {
    renderCard({ id: 'e-7' });

    expect(screen.getByRole('link', { name: 'Rock Night' })).toHaveAttribute('href', '/events/e-7');
  });

  it.each([
    [1, true],
    [10, true],
    [11, false],
    [0, false],
  ])('with %i seats left, shows "Selling fast": %s', (seatsAvailable, shown) => {
    renderCard({ seatsAvailable });

    expect(screen.queryByText('Selling fast') !== null).toBe(shown);
  });
});

describe('EventCard: tiers', () => {
  it('shows "From" the lowest price when there are several tiers', () => {
    mockApi({});
    renderWithProviders(
      <ul>
        <EventCard event={tieredEventFixture()} />
      </ul>,
    );

    expect(screen.getByRole('listitem')).toHaveTextContent('From ₹499.00');
  });

  it('shows just the price for a single tier', () => {
    const { card } = renderCard({ ticketPrice: 499 });

    expect(card).toHaveTextContent('₹499.00');
    expect(card).not.toHaveTextContent('From');
  });
});
