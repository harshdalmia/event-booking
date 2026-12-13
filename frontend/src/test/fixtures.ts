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
  }> = {},
) {
  eventSeq += 1;
  return {
    id: `event-${eventSeq}`,
    eventCode: `EVT-${eventSeq}`,
    name: 'Rock Night',
    venue: 'Arena Hall',
    category: 'CONCERT' as const,
    startsAt: daysFromNow(10),
    ticketPrice: 499,
    seatsAvailable: 40,
    imageUrl: null as string | null,
    createdAt: daysFromNow(-30),
    updatedAt: daysFromNow(-30),
    ...overrides,
  };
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
