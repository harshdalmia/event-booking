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
