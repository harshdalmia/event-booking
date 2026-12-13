import { apiFetch } from './client';
import type { Category } from './bookings';

export type { Category };

/** A kind of ticket, e.g. Basic or VIP, with its own price and seats. */
export interface Tier {
  id: string;
  name: string;
  /** Perks, e.g. "Front row and lounge access". */
  description: string | null;
  price: number;
  seatsAvailable: number;
}

export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  /** The lowest tier price ("from"). */
  ticketPrice: number;
  /** Seats left across all tiers. */
  seatsAvailable: number;
  /** https link to a poster or photo; null when there is none. */
  imageUrl: string | null;
  description: string | null;
  /** At least one, in display order. */
  tiers: Tier[];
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

export interface NewTier {
  name: string;
  price: number;
  seatsAvailable: number;
  description?: string;
}

/** An existing tier's editable fields. Its seats only change through add seats. */
export interface TierChange {
  id: string;
  name: string;
  price: number;
  description: string | null;
}

interface EventDetailsInput {
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  /** ISO date-time */
  startsAt: string;
  /** Left out when there is no image. On edit, null removes it. */
  imageUrl?: string | null;
  /** Left out when empty. On edit, null removes it. */
  description?: string | null;
}

/** Body for creating an event: its details and 1 to 5 tiers. */
export interface EventInput extends EventDetailsInput {
  tiers: NewTier[];
}

/** Body for editing: details, plus tier changes (with an id) and new tiers (without). */
export interface EventUpdate extends Partial<EventDetailsInput> {
  tiers?: (TierChange | NewTier)[];
}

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

/** tierId is needed only when the event has more than one tier. */
export async function addSeats(id: string, seats: number, tierId?: string): Promise<Event> {
  const { event } = await apiFetch<{ event: Event }>(`/events/${encodeURIComponent(id)}/seats`, {
    method: 'POST',
    body: tierId ? { seats, tierId } : { seats },
  });
  return event;
}
