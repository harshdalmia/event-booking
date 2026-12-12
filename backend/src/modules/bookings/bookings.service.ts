import type { Booking, Event } from '@prisma/client';
import { prisma } from '../../config/db';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../errors';
import type { CreateBookingInput } from './bookings.schemas';

const BOOKING_NOT_FOUND = 'Booking not found';

export type BookingDto = Omit<Booking, 'totalPrice'> & { totalPrice: number };

export type BookingWithEventDto = BookingDto & {
  event: Pick<Event, 'id' | 'eventCode' | 'name' | 'venue' | 'category' | 'startsAt'>;
};

/** Prisma returns Decimal (serialised as a string); the API exposes a number. */
export function toBookingDto<T extends Booking>(booking: T): Omit<T, 'totalPrice'> & { totalPrice: number } {
  return { ...booking, totalPrice: booking.totalPrice.toNumber() };
}

export async function createBooking(userId: string, input: CreateBookingInput): Promise<BookingDto> {
  const booking = await prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: input.eventId } });
    if (!event) throw new NotFoundError('Event not found');
    if (event.startsAt <= new Date()) throw new ValidationError('This event has already started');

    // Conditional decrement in one statement: Postgres locks the row, so concurrent
    // bookings re-check the seat count after each other and can never oversell.
    const { count } = await tx.event.updateMany({
      where: { id: event.id, seatsAvailable: { gte: input.tickets } },
      data: { seatsAvailable: { decrement: input.tickets } },
    });
    if (count === 0) throw new ValidationError('Not enough seats available');

    return tx.booking.create({
      data: {
        userId,
        eventId: event.id,
        tickets: input.tickets,
        // Decimal maths, fixed now: later price changes never touch it.
        totalPrice: event.ticketPrice.mul(input.tickets),
      },
    });
  });

  return toBookingDto(booking);
}

export async function listMyBookings(userId: string): Promise<BookingWithEventDto[]> {
  const bookings = await prisma.booking.findMany({
    where: { userId },
    orderBy: { bookedAt: 'desc' },
    include: {
      event: { select: { id: true, eventCode: true, name: true, venue: true, category: true, startsAt: true } },
    },
  });
  return bookings.map(toBookingDto);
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

    await tx.event.update({
      where: { id: existing.eventId },
      data: { seatsAvailable: { increment: existing.tickets } },
    });

    return tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
  });

  return toBookingDto(booking);
}
