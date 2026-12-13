import { Prisma, type Event, type TicketTier } from '@prisma/client';
import { prisma } from '../../config/db';
import { pageMeta, toSkipTake, type Pagination } from '../../common/pagination';
import { ConflictError, NotFoundError, ValidationError } from '../../errors';
import type { AddSeatsInput, CreateEventInput, ListEventsQuery, UpdateEventInput } from './events.schemas';

const DUPLICATE_CODE = 'An event with this event code already exists';
const DUPLICATE_TIER = 'Another tier of this event already has that name';
const NOT_FOUND = 'Event not found';
export const TIER_NOT_FOUND = 'Ticket tier not found for this event';
export const CHOOSE_TIER = 'Choose a ticket tier';

export type TierDto = Pick<TicketTier, 'id' | 'name' | 'description' | 'seatsAvailable'> & { price: number };

export type EventDto = Omit<Event, 'ticketPrice'> & { ticketPrice: number; tiers: TierDto[] };

type EventWithTiers = Event & { tiers: TicketTier[] };

/** Every event query loads its tiers, in display order. */
export const withTiers = { tiers: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } } satisfies Prisma.EventInclude;

export function toTierDto(tier: TicketTier): TierDto {
  return {
    id: tier.id,
    name: tier.name,
    description: tier.description,
    price: tier.price.toNumber(),
    seatsAvailable: tier.seatsAvailable,
  };
}

/** Prisma returns Decimal (serialised as a string); the API exposes numbers. */
export function toEventDto(event: Event | EventWithTiers): EventDto {
  const tiers = 'tiers' in event ? event.tiers.map(toTierDto) : [];
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { tiers: _omit, ...rest } = event as EventWithTiers;
  return { ...rest, ticketPrice: event.ticketPrice.toNumber(), tiers };
}

function isPrismaError(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

/**
 * Service-level check for a friendly 409. The DB unique constraint is still the real guard
 * (it catches two requests racing past this check), so P2002 is also mapped to 409 below.
 * On update, `excludeId` makes the event's own current code not count as a clash.
 */
async function assertEventCodeAvailable(eventCode: string, excludeId?: string): Promise<void> {
  const clash = await prisma.event.findFirst({
    where: { eventCode, ...(excludeId && { NOT: { id: excludeId } }) },
    select: { id: true },
  });
  if (clash) throw new ConflictError(DUPLICATE_CODE);
}

/** The event's "from" price and total seats, recomputed from its tiers. */
async function syncTotals(tx: Prisma.TransactionClient, eventId: string): Promise<void> {
  const totals = await tx.ticketTier.aggregate({
    where: { eventId },
    _min: { price: true },
    _sum: { seatsAvailable: true },
  });
  await tx.event.update({
    where: { id: eventId },
    data: { ticketPrice: totals._min.price ?? 0, seatsAvailable: totals._sum.seatsAvailable ?? 0 },
  });
}

/** Which tier to use: the one asked for (it must be this event's), or the only one. */
export function pickTier<T extends { id: string }>(tiers: T[], tierId: string | undefined): T {
  if (tierId) {
    const tier = tiers.find((t) => t.id === tierId);
    if (!tier) throw new ValidationError(TIER_NOT_FOUND);
    return tier;
  }
  if (tiers.length !== 1) throw new ValidationError(CHOOSE_TIER);
  return tiers[0];
}

export async function createEvent(input: CreateEventInput): Promise<EventDto> {
  await assertEventCodeAvailable(input.eventCode);
  const { tiers, ...event } = input;
  try {
    const created = await prisma.event.create({
      data: {
        ...event,
        ticketPrice: Math.min(...tiers.map((t) => t.price)),
        seatsAvailable: tiers.reduce((sum, t) => sum + t.seatsAvailable, 0),
        tiers: { create: tiers.map((tier, index) => ({ ...tier, sortOrder: index })) },
      },
      include: withTiers,
    });
    return toEventDto(created);
  } catch (err) {
    if (isPrismaError(err, 'P2002')) throw new ConflictError(DUPLICATE_CODE);
    throw err;
  }
}

export async function updateEvent(id: string, input: UpdateEventInput): Promise<EventDto> {
  if (input.eventCode !== undefined) await assertEventCodeAvailable(input.eventCode, id);
  const { tiers: tierChanges, ticketPrice, ...fields } = input;

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.event.findUnique({ where: { id }, include: withTiers });
      if (!existing) throw new NotFoundError(NOT_FOUND);

      if (ticketPrice !== undefined) {
        // A plain price only makes sense for an event with a single tier.
        if (existing.tiers.length !== 1) {
          throw new ValidationError('This event has several tiers: change their prices in tiers');
        }
        await tx.ticketTier.update({ where: { id: existing.tiers[0].id }, data: { price: ticketPrice } });
      }

      let nextOrder = existing.tiers.length;
      for (const change of tierChanges ?? []) {
        if ('id' in change) {
          const { id: tierId, ...data } = change;
          if (!existing.tiers.some((t) => t.id === tierId)) throw new ValidationError(TIER_NOT_FOUND);
          await tx.ticketTier.update({ where: { id: tierId }, data });
        } else {
          await tx.ticketTier.create({ data: { ...change, eventId: id, sortOrder: nextOrder++ } });
        }
      }

      if (existing.tiers.length + (tierChanges ?? []).filter((c) => !('id' in c)).length > 5) {
        throw new ValidationError('An event can have at most 5 tiers');
      }

      await tx.event.update({ where: { id }, data: fields });
      await syncTotals(tx, id);
      return toEventDto(await tx.event.findUniqueOrThrow({ where: { id }, include: withTiers }));
    });
  } catch (err) {
    if (isPrismaError(err, 'P2002')) {
      // Either the event code or a tier name clashed.
      const target = String((err as Prisma.PrismaClientKnownRequestError).meta?.target ?? '');
      throw new ConflictError(target.includes('name') ? DUPLICATE_TIER : DUPLICATE_CODE);
    }
    throw err;
  }
}

export async function addSeats(id: string, input: AddSeatsInput): Promise<EventDto> {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id }, include: withTiers });
    if (!event) throw new NotFoundError(NOT_FOUND);
    const tier = pickTier(event.tiers, input.tierId);

    await tx.ticketTier.update({ where: { id: tier.id }, data: { seatsAvailable: { increment: input.seats } } });
    const updated = await tx.event.update({
      where: { id },
      data: { seatsAvailable: { increment: input.seats } },
      include: withTiers,
    });
    return toEventDto(updated);
  });
}

export async function deleteEvent(id: string): Promise<void> {
  // One statement: only deletes if there are no confirmed bookings, so a booking
  // made between a check and the delete can't be cascaded away.
  const { count } = await prisma.event.deleteMany({
    where: { id, bookings: { none: { status: 'CONFIRMED' } } },
  });
  if (count === 1) return;

  const exists = await prisma.event.count({ where: { id } });
  if (!exists) throw new NotFoundError(NOT_FOUND);
  throw new ConflictError('Cannot delete an event that has confirmed bookings');
}

export async function getEvent(id: string): Promise<EventDto> {
  const event = await prisma.event.findUnique({ where: { id }, include: withTiers });
  if (!event) throw new NotFoundError(NOT_FOUND);
  return toEventDto(event);
}

function buildEventWhere(query: ListEventsQuery, now: Date): Prisma.EventWhereInput {
  const contains = (value: string) => ({ contains: value, mode: 'insensitive' as const });

  // Upcoming: from now (or a later `from`). Past: before now, within any from/to given.
  const startsAt: Prisma.DateTimeFilter =
    query.period === 'past'
      ? { lt: now, gte: query.from, lte: query.to }
      : { gte: query.from && query.from > now ? query.from : now, lte: query.to };

  return {
    startsAt,
    name: query.name ? contains(query.name) : undefined,
    venue: query.venue ? contains(query.venue) : undefined,
    category: query.category,
    ticketPrice: { gte: query.minPrice, lte: query.maxPrice },
    OR: query.q
      ? [{ name: contains(query.q) }, { venue: contains(query.q) }, { eventCode: contains(query.q) }]
      : undefined,
  };
}

/** Used by both GET /api/events and GET /api/events/search. */
export async function listEvents(
  query: ListEventsQuery,
): Promise<{ events: EventDto[]; pagination: Pagination }> {
  const where = buildEventWhere(query, new Date());
  const [events, total] = await prisma.$transaction([
    prisma.event.findMany({
      where,
      // Upcoming: soonest first. Past: most recent first.
      orderBy: { startsAt: query.period === 'past' ? 'desc' : 'asc' },
      include: withTiers,
      ...toSkipTake(query.page, query.pageSize),
    }),
    prisma.event.count({ where }),
  ]);

  return { events: events.map(toEventDto), pagination: pageMeta(query.page, query.pageSize, total) };
}
