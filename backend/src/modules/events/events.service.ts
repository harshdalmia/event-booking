import { Prisma, type Event } from '@prisma/client';
import { prisma } from '../../config/db';
import { pageMeta, toSkipTake, type Pagination } from '../../common/pagination';
import { ConflictError, NotFoundError } from '../../errors';
import type { AddSeatsInput, CreateEventInput, ListEventsQuery, UpdateEventInput } from './events.schemas';

const DUPLICATE_CODE = 'An event with this event code already exists';
const NOT_FOUND = 'Event not found';

export type EventDto = Omit<Event, 'ticketPrice'> & { ticketPrice: number };

/** Prisma returns Decimal (serialised as a string); the API exposes a number. */
export function toEventDto(event: Event): EventDto {
  return { ...event, ticketPrice: event.ticketPrice.toNumber() };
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

export async function createEvent(input: CreateEventInput): Promise<EventDto> {
  await assertEventCodeAvailable(input.eventCode);
  try {
    return toEventDto(await prisma.event.create({ data: input }));
  } catch (err) {
    if (isPrismaError(err, 'P2002')) throw new ConflictError(DUPLICATE_CODE);
    throw err;
  }
}

export async function updateEvent(id: string, input: UpdateEventInput): Promise<EventDto> {
  if (input.eventCode !== undefined) await assertEventCodeAvailable(input.eventCode, id);
  try {
    return toEventDto(await prisma.event.update({ where: { id }, data: input }));
  } catch (err) {
    if (isPrismaError(err, 'P2002')) throw new ConflictError(DUPLICATE_CODE);
    if (isPrismaError(err, 'P2025')) throw new NotFoundError(NOT_FOUND);
    throw err;
  }
}

export async function addSeats(id: string, input: AddSeatsInput): Promise<EventDto> {
  try {
    const event = await prisma.event.update({
      where: { id },
      data: { seatsAvailable: { increment: input.seats } },
    });
    return toEventDto(event);
  } catch (err) {
    if (isPrismaError(err, 'P2025')) throw new NotFoundError(NOT_FOUND);
    throw err;
  }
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
  const event = await prisma.event.findUnique({ where: { id } });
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
      ...toSkipTake(query.page, query.pageSize),
    }),
    prisma.event.count({ where }),
  ]);

  return { events: events.map(toEventDto), pagination: pageMeta(query.page, query.pageSize, total) };
}
