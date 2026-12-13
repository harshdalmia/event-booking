import type { Booking, Event, TicketTier, User } from '@prisma/client';
import { prisma } from '../../config/db';
import { env } from '../../config/env';
import { mailer } from '../../services/mailer';
import { pageMeta, toSkipTake, type Pagination } from '../../common/pagination';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../errors';
import { pickTier, withTiers } from '../events/events.service';
import type { CreateBookingInput, ListAllBookingsQuery } from './bookings.schemas';

const BOOKING_NOT_FOUND = 'Booking not found';

export type BookingDto = Omit<Booking, 'totalPrice'> & { totalPrice: number };

export type BookingWithEventDto = BookingDto & {
  event: Pick<Event, 'id' | 'eventCode' | 'name' | 'venue' | 'category' | 'startsAt'>;
  tier: Pick<TicketTier, 'id' | 'name'>;
};

export type AdminBookingDto = BookingWithEventDto & { user: Pick<User, 'id' | 'name' | 'email'> };

const eventSummarySelect = {
  id: true,
  eventCode: true,
  name: true,
  venue: true,
  category: true,
  startsAt: true,
} as const;

const tierSummarySelect = { id: true, name: true } as const;

/** Prisma returns Decimal (serialised as a string); the API exposes a number. */
export function toBookingDto<T extends Booking>(booking: T): Omit<T, 'totalPrice'> & { totalPrice: number } {
  return { ...booking, totalPrice: booking.totalPrice.toNumber() };
}

export async function createBooking(userId: string, input: CreateBookingInput): Promise<BookingDto> {
  const { booking, event, user, tier } = await prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: input.eventId }, include: withTiers });
    if (!event) throw new NotFoundError('Event not found');
    if (event.startsAt <= new Date()) throw new ValidationError('This event has already started');
    const tier = pickTier(event.tiers, input.tierId);

    // Conditional decrement in one statement: Postgres locks the tier's row, so concurrent
    // bookings re-check its seat count after each other and can never oversell it.
    const { count } = await tx.ticketTier.updateMany({
      where: { id: tier.id, seatsAvailable: { gte: input.tickets } },
      data: { seatsAvailable: { decrement: input.tickets } },
    });
    if (count === 0) throw new ValidationError('Not enough seats available');
    // The event's total follows its tiers.
    await tx.event.update({ where: { id: event.id }, data: { seatsAvailable: { decrement: input.tickets } } });

    const booking = await tx.booking.create({
      data: {
        userId,
        eventId: event.id,
        tierId: tier.id,
        tickets: input.tickets,
        // Decimal maths, fixed now: later price changes never touch it.
        totalPrice: tier.price.mul(input.tickets),
      },
    });
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true } });
    return { booking, event, user, tier };
  });

  const dto = toBookingDto(booking);

  // Not awaited: the booking is already saved, so the user shouldn't wait for (or be
  // failed by) the email server. Failures are logged and the booking stands.
  mailer
    .sendBookingConfirmation(user.email, {
      name: user.name,
      bookingId: dto.id,
      eventName: event.name,
      venue: event.venue,
      startsAt: event.startsAt,
      tickets: dto.tickets,
      tierName: tier.name,
      totalPrice: dto.totalPrice,
      manageUrl: `${env.APP_URL}/bookings`,
    })
    .catch((err) => console.error('[bookings] Failed to send booking confirmation email', err));

  return dto;
}

export async function listMyBookings(userId: string): Promise<BookingWithEventDto[]> {
  const bookings = await prisma.booking.findMany({
    where: { userId },
    orderBy: { bookedAt: 'desc' },
    include: {
      event: { select: eventSummarySelect },
      tier: { select: tierSummarySelect },
    },
  });
  return bookings.map(toBookingDto);
}

/** Admin view: every user's bookings, newest first. */
export async function listAllBookings(
  query: ListAllBookingsQuery,
): Promise<{ bookings: AdminBookingDto[]; pagination: Pagination }> {
  const where = { eventId: query.eventId, status: query.status };
  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      orderBy: { bookedAt: 'desc' },
      include: {
        // Explicit select: never leaks passwordHash.
        user: { select: { id: true, name: true, email: true } },
        event: { select: eventSummarySelect },
        tier: { select: tierSummarySelect },
      },
      ...toSkipTake(query.page, query.pageSize),
    }),
    prisma.booking.count({ where }),
  ]);

  return { bookings: bookings.map(toBookingDto), pagination: pageMeta(query.page, query.pageSize, total) };
}

export async function cancelBooking(userId: string, bookingId: string): Promise<BookingDto> {
  const booking = await prisma.$transaction(async (tx) => {
    const existing = await tx.booking.findUnique({ where: { id: bookingId }, include: { event: true } });
    if (!existing) throw new NotFoundError(BOOKING_NOT_FOUND);
    if (existing.userId !== userId) throw new ForbiddenError('You can only cancel your own bookings');
    if (existing.status === 'CANCELLED') throw new ConflictError('This booking is already cancelled');
    if (existing.event.startsAt <= new Date()) {
      throw new ValidationError('Bookings cannot be cancelled after the event has started');
    }

    // Only flips a CONFIRMED booking, so two concurrent cancels can't both return seats.
    const { count } = await tx.booking.updateMany({
      where: { id: bookingId, status: 'CONFIRMED' },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });
    if (count === 0) throw new ConflictError('This booking is already cancelled');

    await tx.ticketTier.update({
      where: { id: existing.tierId },
      data: { seatsAvailable: { increment: existing.tickets } },
    });
    await tx.event.update({
      where: { id: existing.eventId },
      data: { seatsAvailable: { increment: existing.tickets } },
    });

    return tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
  });

  return toBookingDto(booking);
}
