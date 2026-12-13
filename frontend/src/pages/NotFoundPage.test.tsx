import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { App } from '../App';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';

describe('NotFoundPage', () => {
  it('is shown for an unknown URL, with a way back to the events', async () => {
    mockApi({});

    renderWithProviders(<App />, { route: '/this/does/not/exist' });

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/');
  });

  it('is not shown for a real page', async () => {
    mockApi({ 'GET /api/events': { status: 200, body: { events: [], pagination: { page: 1, pageSize: 12, total: 0, totalPages: 0 } } } });

    renderWithProviders(<App />, { route: '/' });

    expect(await screen.findByText('No events found.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Page not found' })).not.toBeInTheDocument();
  });
});
