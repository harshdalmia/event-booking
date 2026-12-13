export const jane = {
  id: 'user-1',
  name: 'Jane Doe',
  email: 'jane@example.com',
  role: 'USER' as const,
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-01T00:00:00.000Z',
};

export const admin = {
  ...jane,
  id: 'admin-1',
  name: 'Ada Admin',
  email: 'admin@example.com',
  role: 'ADMIN' as const,
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysFromNow(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

let bookingSeq = 0;

/** A booking as GET /api/bookings/me returns it (with the event summary). */
export function bookingFixture(
  overrides: Partial<{
    id: string;
    tickets: number;
    totalPrice: number;
    status: 'CONFIRMED' | 'CANCELLED';
    cancelledAt: string | null;
    tier: { id: string; name: string };
  }> = {},
  event: Partial<{ id: string; name: string; venue: string; startsAt: string; eventCode: string }> = {},
) {
  bookingSeq += 1;
  const id = overrides.id ?? `booking-${bookingSeq}`;
  return {
    id,
    userId: jane.id,
    eventId: event.id ?? `event-${bookingSeq}`,
    tickets: 2,
    totalPrice: 998,
    status: 'CONFIRMED' as const,
    bookedAt: daysFromNow(-1),
    cancelledAt: null,
    tierId: overrides.tier?.id ?? `tier-${bookingSeq}`,
    tier: { id: `tier-${bookingSeq}`, name: 'General' },
    ...overrides,
    event: {
      id: event.id ?? `event-${bookingSeq}`,
      eventCode: event.eventCode ?? `EVT-${bookingSeq}`,
      name: event.name ?? 'Rock Night',
      venue: event.venue ?? 'Arena Hall',
      category: 'CONCERT' as const,
      startsAt: event.startsAt ?? daysFromNow(10),
    },
  };
}

let eventSeq = 0;

/** An event as the events API returns it. */
export function eventFixture(
  overrides: Partial<{
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category: 'CONCERT' | 'CONFERENCE' | 'SPORTS' | 'THEATRE';
    startsAt: string;
    ticketPrice: number;
    seatsAvailable: number;
    imageUrl: string | null;
    description: string | null;
    tiers: TierFixture[];
  }> = {},
) {
  eventSeq += 1;
  const base = {
    id: `event-${eventSeq}`,
    eventCode: `EVT-${eventSeq}`,
    name: 'Rock Night',
    venue: 'Arena Hall',
    category: 'CONCERT' as const,
    startsAt: daysFromNow(10),
    ticketPrice: 499,
    seatsAvailable: 40,
    imageUrl: null as string | null,
    description: null as string | null,
    createdAt: daysFromNow(-30),
    updatedAt: daysFromNow(-30),
    ...overrides,
  };
  // Like the API: one "General" tier holding the price and seats, unless tiers are given.
  const tiers = overrides.tiers ?? [
    { id: `tier-${eventSeq}`, name: 'General', price: base.ticketPrice, seatsAvailable: base.seatsAvailable, description: null },
  ];
  return { ...base, tiers };
}

export interface TierFixture {
  id: string;
  name: string;
  price: number;
  seatsAvailable: number;
  description: string | null;
}

/** An event with Basic ₹499 × 100, Advanced ₹999 × 40 and VIP ₹2,499 × 2 (lowest price, total seats). */
export function tieredEventFixture(overrides: Parameters<typeof eventFixture>[0] = {}) {
  const tiers: TierFixture[] = [
    { id: 'tier-basic', name: 'Basic', price: 499, seatsAvailable: 100, description: null },
    { id: 'tier-advanced', name: 'Advanced', price: 999, seatsAvailable: 40, description: 'Closer to the stage' },
    { id: 'tier-vip', name: 'VIP', price: 2499, seatsAvailable: 2, description: 'Front row and lounge access' },
  ];
  return eventFixture({ ticketPrice: 499, seatsAvailable: 142, tiers, ...overrides });
}

export function pageOf<T>(items: T[], page = 1, pageSize = 12, total = items.length) {
  return { page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
}

/** A booking as the admin endpoint GET /api/bookings returns it (with user and event). */
export function adminBookingFixture(
  overrides: Parameters<typeof bookingFixture>[0] = {},
  event: Parameters<typeof bookingFixture>[1] = {},
  user: Partial<{ id: string; name: string; email: string }> = {},
) {
  return {
    ...bookingFixture(overrides, event),
    user: { id: user.id ?? jane.id, name: user.name ?? jane.name, email: user.email ?? jane.email },
  };
}
