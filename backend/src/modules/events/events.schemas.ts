import { z } from 'zod';
import { Category } from '@prisma/client';
import { paginationQueryShape } from '../../common/pagination';

const category = z.enum(Category);

/** Accepts a full ISO datetime ("2027-01-31T18:00:00Z") or a plain date ("2027-01-31"). */
const isoDateOrDateTime = z.union([z.iso.datetime({ offset: true }), z.iso.date()]);

const price = z.number().nonnegative().max(99_999_999.99);

/** https only: an http image on an https page would be blocked as mixed content. null removes it. */
const imageUrl = z.url({ protocol: /^https$/, error: 'Image URL must be an https:// link' }).max(2000).nullable();

export const createEventSchema = z.object({
  eventCode: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(200),
  venue: z.string().trim().min(1).max(200),
  category,
  startsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  ticketPrice: price,
  seatsAvailable: z.number().int().nonnegative(),
  imageUrl: imageUrl.optional(),
});

/**
 * seatsAvailable is left out on purpose: after creation it only changes through bookings,
 * cancellations and POST /:id/seats. strict() turns any unknown field (including it) into a 400.
 */
export const updateEventSchema = createEventSchema.omit({ seatsAvailable: true }).partial().strict();

export const addSeatsSchema = z.object({
  // Strict number: "5" is rejected, not coerced.
  seats: z.number().int().positive().max(1_000_000),
});

const eventFiltersShape = {
  name: z.string().trim().min(1).optional(),
  venue: z.string().trim().min(1).optional(),
  category: category.optional(),
  from: isoDateOrDateTime.transform((value) => new Date(value)).optional(),
  // A plain date for `to` includes that whole day.
  to: isoDateOrDateTime
    .transform((value) => (value.length === 10 ? new Date(`${value}T23:59:59.999Z`) : new Date(value)))
    .optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  /** "past" is admin only (enforced by the route); everyone else gets upcoming events. */
  period: z.enum(['upcoming', 'past']).default('upcoming'),
  ...paginationQueryShape,
};

type RangeFields = { minPrice?: number; maxPrice?: number; from?: Date; to?: Date };

function checkRanges(q: RangeFields, ctx: z.RefinementCtx): void {
  if (q.minPrice !== undefined && q.maxPrice !== undefined && q.minPrice > q.maxPrice) {
    ctx.addIssue({ code: 'custom', message: 'minPrice must not be greater than maxPrice', path: ['minPrice'] });
  }
  if (q.from !== undefined && q.to !== undefined && q.from > q.to) {
    ctx.addIssue({ code: 'custom', message: 'from must not be after to', path: ['from'] });
  }
}

export const listEventsQuerySchema = z.object(eventFiltersShape).superRefine(checkRanges);

/** Free-text search: q matches name, venue or event code. All list filters still apply. */
export const searchEventsQuerySchema = z
  .object({ ...eventFiltersShape, q: z.string().trim().min(1).max(100) })
  .superRefine(checkRanges);

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type ListEventsQuery = z.infer<typeof listEventsQuerySchema> & { q?: string };
export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
