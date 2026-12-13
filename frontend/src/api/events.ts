import { apiFetch } from './client';
import type { Category } from './bookings';

export type { Category };

export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
  /** https link to a poster or photo; null when there is none. */
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** All optional; empty values are left out of the request. Dates are plain "YYYY-MM-DD". */
export interface EventFilters {
  q?: string;
  category?: Category | '';
  from?: string;
  to?: string;
  minPrice?: string;
  maxPrice?: string;
  /** "past" is admin only; leave it out for upcoming events. */
  period?: 'upcoming' | 'past';
  page?: number;
  pageSize?: number;
}

export async function listEvents(filters: EventFilters): Promise<{ events: Event[]; pagination: Pagination }> {
  const { q, page = 1, pageSize = 12, ...rest } = filters;
  const params = new URLSearchParams();

  if (q) params.set('q', q);
  for (const [key, value] of Object.entries(rest)) {
    if (value) params.set(key, String(value));
  }
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));

  // Free text needs the search endpoint; it accepts all the same filters.
  const path = q ? '/events/search' : '/events';
  return apiFetch(`${path}?${params}`);
}

export async function getEvent(id: string): Promise<Event> {
  const { event } = await apiFetch<{ event: Event }>(`/events/${encodeURIComponent(id)}`);
  return event;
}

/** Body for creating an event. Edits send the same fields minus seatsAvailable. */
export interface EventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  /** ISO date-time */
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
  /** Left out when there is no image. On edit, null removes the image. */
  imageUrl?: string | null;
}

export type EventUpdate = Partial<Omit<EventInput, 'seatsAvailable'>>;

export async function createEvent(input: EventInput): Promise<Event> {
  const { event } = await apiFetch<{ event: Event }>('/events', { method: 'POST', body: input });
  return event;
}

export async function updateEvent(id: string, input: EventUpdate): Promise<Event> {
  const { event } = await apiFetch<{ event: Event }>(`/events/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  });
  return event;
}

export async function deleteEvent(id: string): Promise<void> {
  await apiFetch<void>(`/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function addSeats(id: string, seats: number): Promise<Event> {
  const { event } = await apiFetch<{ event: Event }>(`/events/${encodeURIComponent(id)}/seats`, {
    method: 'POST',
    body: { seats },
  });
  return event;
}
