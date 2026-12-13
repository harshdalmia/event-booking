import { Prisma, type Booking, type Event, type User } from '@prisma/client';
import { toPublicUser } from '../../src/modules/auth/auth.service';
import { toEventDto } from '../../src/modules/events/events.service';
import { toBookingDto } from '../../src/modules/bookings/bookings.service';

const now = new Date('2027-01-01T00:00:00Z');

describe('toPublicUser', () => {
  it('never includes the password hash or the token version', () => {
    const user: User = {
      id: 'u1',
      name: 'Jane',
      email: 'jane@example.com',
      passwordHash: '$2b$10$secret',
      role: 'USER',
      tokenVersion: 3,
      createdAt: now,
      updatedAt: now,
    };

    const result = toPublicUser(user);

    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('tokenVersion');
    expect(JSON.stringify(result)).not.toContain('$2b$');
    expect(result).toMatchObject({ id: 'u1', email: 'jane@example.com', role: 'USER' });
  });
});

describe('toEventDto', () => {
  it('turns the Decimal ticketPrice into a plain number', () => {
    const event: Event = {
      id: 'e1',
      eventCode: 'E-1',
      name: 'Show',
      venue: 'Hall',
      category: 'CONCERT',
      startsAt: now,
      ticketPrice: new Prisma.Decimal('49.99'),
      seatsAvailable: 10,
      imageUrl: null,
      description: null,
      createdAt: now,
      updatedAt: now,
    };

    expect(toEventDto(event).ticketPrice).toBe(49.99);
  });
});

describe('toBookingDto', () => {
  it('turns the Decimal totalPrice into a plain number and keeps extra fields', () => {
    const booking: Booking & { event: { name: string } } = {
      id: 'b1',
      userId: 'u1',
      eventId: 'e1',
      tierId: 't1',
      tickets: 3,
      totalPrice: new Prisma.Decimal('49.99').mul(3),
      status: 'CONFIRMED',
      bookedAt: now,
      cancelledAt: null,
      event: { name: 'Show' },
    };

    const result = toBookingDto(booking);

    expect(result.totalPrice).toBe(149.97);
    expect(result.event).toEqual({ name: 'Show' });
  });
});
