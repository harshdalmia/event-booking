import { z } from 'zod';

export const createBookingSchema = z.object({
  eventId: z.uuid(),
  // Strict number: "2" is rejected, not coerced.
  tickets: z.number().int().positive().max(1_000_000),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
