import { randomUUID } from 'node:crypto';
import { createBookingSchema } from '../../src/modules/bookings/bookings.schemas';

const eventId = randomUUID();

describe('createBookingSchema', () => {
  it('accepts a positive integer number of tickets', () => {
    expect(createBookingSchema.parse({ eventId, tickets: 2 })).toEqual({ eventId, tickets: 2 });
  });

  it.each([0, -1, 2.5, '2', undefined, 2_000_000])('rejects tickets = %p', (tickets) => {
    expect(createBookingSchema.safeParse({ eventId, tickets }).success).toBe(false);
  });

  it('rejects an eventId that is not a UUID', () => {
    expect(createBookingSchema.safeParse({ eventId: 'abc', tickets: 1 }).success).toBe(false);
  });
});
