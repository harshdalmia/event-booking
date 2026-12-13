import { z } from 'zod';
import { Category } from '@prisma/client';
import { paginationQueryShape } from '../../common/pagination';

const category = z.enum(Category);

/** Accepts a full ISO datetime ("2027-01-31T18:00:00Z") or a plain date ("2027-01-31"). */
const isoDateOrDateTime = z.union([z.iso.datetime({ offset: true }), z.iso.date()]);

const price = z.number().nonnegative().max(99_999_999.99);

/** https only: an http image on an https page would be blocked as mixed content. null removes it. */
const imageUrl = z.url({ protocol: /^https$/, error: 'Image URL must be an https:// link' }).max(2000).nullable();

const description = z.string().trim().max(2000).nullable();

const tierName = z.string().trim().min(1).max(50);
const tierDescription = z.string().trim().max(300).nullable();
const seats = z.number().int().nonnegative();

const newTierSchema = z.object({
  name: tierName,
  price,
  seatsAvailable: seats,
  description: tierDescription.optional(),
});

export const MAX_TIERS = 5;

/** The fields every event has, apart from its prices and seats. */
const eventFields = {
  eventCode: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(200),
  venue: z.string().trim().min(1).max(200),
  category,
  startsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  imageUrl: imageUrl.optional(),
  description: description.optional(),
};

function hasDuplicateNames(names: string[]): boolean {
  const lower = names.map((n) => n.toLowerCase());
  return new Set(lower).size !== lower.length;
}

/**
 * Either `tiers` (1 to 5), or a plain `ticketPrice` + `seatsAvailable`, which becomes one
 * "General" tier. Both shapes come out the same: the event fields plus `tiers`.
 */
export const createEventSchema = z
  .object({
    ...eventFields,
    ticketPrice: price.optional(),
    seatsAvailable: seats.optional(),
    tiers: z.array(newTierSchema).min(1).max(MAX_TIERS).optional(),
  })
  .superRefine((input, ctx) => {
    const plain = input.ticketPrice !== undefined || input.seatsAvailable !== undefined;
    if (input.tiers && plain) {
      ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'Give either tiers or ticketPrice and seatsAvailable, not both' });
    } else if (!input.tiers && (input.ticketPrice === undefined || input.seatsAvailable === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'Give tiers, or ticketPrice and seatsAvailable' });
    }
    if (input.tiers && hasDuplicateNames(input.tiers.map((t) => t.name))) {
      ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'Each tier needs a different name' });
    }
  })
  .transform(({ ticketPrice, seatsAvailable, tiers, ...event }) => ({
    ...event,
    tiers: tiers ?? [{ name: 'General', price: ticketPrice!, seatsAvailable: seatsAvailable!, description: null }],
  }));

/** An existing tier: name, price and description can change. Seats only change through add seats. */
const tierChangeSchema = z
  .object({ id: z.uuid(), name: tierName.optional(), price: price.optional(), description: tierDescription.optional() })
  .strict();

/**
 * seatsAvailable is left out on purpose: after creation it only changes through bookings,
 * cancellations and POST /:id/seats. strict() turns any unknown field (including it) into a 400.
 * `tiers` lists changes: items with an id edit that tier, items without one add a new tier.
 * A plain `ticketPrice` is allowed only for an event with a single tier.
 */
export const updateEventSchema = z
  .object({
    ...eventFields,
    ticketPrice: price,
    tiers: z.array(z.union([tierChangeSchema, newTierSchema.strict()])).max(MAX_TIERS),
  })
  .partial()
  .strict();

export const addSeatsSchema = z.object({
  // Strict number: "5" is rejected, not coerced.
  seats: z.number().int().positive().max(1_000_000),
  /** Required when the event has more than one tier. */
  tierId: z.uuid().optional(),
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
