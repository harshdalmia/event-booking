import { z } from 'zod';
import { BookingStatus } from '@prisma/client';
import { paginationQueryShape } from '../../common/pagination';

export const createBookingSchema = z.object({
  eventId: z.uuid(),
  // Strict number: "2" is rejected, not coerced.
  tickets: z.number().int().positive().max(1_000_000),
  /** Required when the event has more than one tier. */
  tierId: z.uuid().optional(),
});

export const listAllBookingsQuerySchema = z.object({
  eventId: z.uuid().optional(),
  status: z.enum(BookingStatus).optional(),
  ...paginationQueryShape,
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListAllBookingsQuery = z.infer<typeof listAllBookingsQuerySchema>;
