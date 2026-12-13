import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { Event, Prisma } from '@prisma/client';
import { app } from '../../src/app';
import { mailer } from '../../src/services/mailer';
import { prisma, resetDb } from '../helpers/db';
import { loginAs } from '../helpers/auth';

const DAY_MS = 24 * 60 * 60 * 1000;

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * DAY_MS);
}

/**
 * Insert an event directly so bookings tests don't depend on the events API.
 * Like the API, it gets one "General" tier holding its price and seats.
 */
function createEventRecord(overrides: Partial<Prisma.EventCreateInput> = {}): Promise<Event> {
  const data = {
    eventCode: `EVT-${randomUUID().slice(0, 8)}`,
    name: 'Rock Night',
    venue: 'Arena Hall',
    category: 'CONCERT' as const,
    startsAt: daysFromNow(10),
    ticketPrice: 49.99,
    seatsAvailable: 10,
    ...overrides,
  };
  return prisma.event.create({
    data: {
      ...data,
      tiers: { create: [{ name: 'General', price: data.ticketPrice, seatsAvailable: data.seatsAvailable }] },
    },
  });
}

/** An event with three tiers: Basic ₹499 × 100, Advanced ₹999 × 40, VIP ₹2,499 × 2. */
async function createTieredEvent(overrides: Partial<Prisma.EventCreateInput> = {}) {
  const event = await prisma.event.create({
    data: {
      eventCode: `EVT-${randomUUID().slice(0, 8)}`,
      name: 'Arena Show',
      venue: 'Arena Hall',
      category: 'CONCERT',
      startsAt: daysFromNow(10),
      ticketPrice: 499,
      seatsAvailable: 142,
      ...overrides,
      tiers: {
        create: [
          { name: 'Basic', price: 499, seatsAvailable: 100, sortOrder: 0 },
          { name: 'Advanced', price: 999, seatsAvailable: 40, sortOrder: 1 },
          { name: 'VIP', price: 2499, seatsAvailable: 2, sortOrder: 2 },
        ],
      },
    },
    include: { tiers: { orderBy: { sortOrder: 'asc' } } },
  });
  const [basic, advanced, vip] = event.tiers;
  return { event, basic, advanced, vip };
}

async function tierSeatsLeft(tierId: string): Promise<number> {
  return (await prisma.ticketTier.findUniqueOrThrow({ where: { id: tierId } })).seatsAvailable;
}

async function seatsLeft(eventId: string): Promise<number> {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  return event.seatsAvailable;
}

function book(token: string, body: Record<string, unknown>) {
  return request(app).post('/api/bookings').set('Authorization', `Bearer ${token}`).send(body);
}

function myBookings(token: string) {
  return request(app).get('/api/bookings/me').set('Authorization', `Bearer ${token}`);
}

function cancel(token: string, bookingId: string) {
  return request(app).patch(`/api/bookings/${bookingId}/cancel`).set('Authorization', `Bearer ${token}`);
}

function addSeats(token: string, eventId: string, body: Record<string, unknown>) {
  return request(app).post(`/api/events/${eventId}/seats`).set('Authorization', `Bearer ${token}`).send(body);
}

let userToken: string;
let userId: string;

beforeEach(async () => {
  await resetDb();
  const { user, token } = await loginAs('USER');
  userToken = token;
  userId = user.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/bookings', () => {
  it('creates a booking (201), decreases seats and sets total = price × tickets', async () => {
    const event = await createEventRecord({ ticketPrice: 49.99, seatsAvailable: 10 });

    const res = await book(userToken, { eventId: event.id, tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      id: expect.any(String),
      userId,
      eventId: event.id,
      tickets: 3,
      totalPrice: 149.97,
      status: 'CONFIRMED',
      bookedAt: expect.any(String),
      cancelledAt: null,
    });
    expect(await seatsLeft(event.id)).toBe(7);
  });

  it('allows booking exactly the seats that are left', async () => {
    const event = await createEventRecord({ seatsAvailable: 4 });

    const res = await book(userToken, { eventId: event.id, tickets: 4 });

    expect(res.status).toBe(201);
    expect(await seatsLeft(event.id)).toBe(0);
  });

  it.each<[string, Record<string, unknown>]>([
    ['0 tickets', { tickets: 0 }],
    ['-1 tickets', { tickets: -1 }],
    ['2.5 tickets', { tickets: 2.5 }],
    ['tickets as a string "2"', { tickets: '2' }],
    ['missing tickets', {}],
    ['more tickets than seats left', { tickets: 11 }],
  ])('returns 400 for %s and leaves seats unchanged', async (_label, body) => {
    const event = await createEventRecord({ seatsAvailable: 10 });

    const res = await book(userToken, { eventId: event.id, ...body });

    expect(res.status).toBe(400);
    expect(await seatsLeft(event.id)).toBe(10);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('returns 400 for an event that has already started', async () => {
    const event = await createEventRecord({ startsAt: daysFromNow(-1), seatsAvailable: 10 });

    const res = await book(userToken, { eventId: event.id, tickets: 1 });

    expect(res.status).toBe(400);
    expect(await seatsLeft(event.id)).toBe(10);
  });

  it('returns 404 for an event that does not exist', async () => {
    const res = await book(userToken, { eventId: randomUUID(), tickets: 1 });

    expect(res.status).toBe(404);
  });

  it('returns 401 without a token', async () => {
    const event = await createEventRecord();

    const res = await request(app).post('/api/bookings').send({ eventId: event.id, tickets: 1 });

    expect(res.status).toBe(401);
  });

  it('keeps the total fixed when the ticket price changes later', async () => {
    const event = await createEventRecord({ ticketPrice: 49.99 });
    const created = await book(userToken, { eventId: event.id, tickets: 2 });

    await prisma.event.update({ where: { id: event.id }, data: { ticketPrice: 199 } });

    const res = await myBookings(userToken);
    const booking = res.body.bookings.find((b: { id: string }) => b.id === created.body.booking.id);
    expect(booking.totalPrice).toBe(99.98);
  });

  it('lets exactly one of several concurrent bookings take the last seats', async () => {
    const event = await createEventRecord({ seatsAvailable: 2 });
    const users = await Promise.all(Array.from({ length: 5 }, () => loginAs('USER')));

    const results = await Promise.all(users.map(({ token }) => book(token, { eventId: event.id, tickets: 2 })));

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s !== 201).every((s) => s === 400)).toBe(true);
    expect(await seatsLeft(event.id)).toBe(0);
    expect(await prisma.booking.count({ where: { status: 'CONFIRMED' } })).toBe(1);
  });
});

describe('POST /api/bookings: confirmation email', () => {
  let confirmSpy: jest.SpiedFunction<typeof mailer.sendBookingConfirmation>;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    confirmSpy = jest.spyOn(mailer, 'sendBookingConfirmation').mockResolvedValue();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    confirmSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('emails the booking details to the user who booked', async () => {
    const event = await createEventRecord({ name: 'Jazz Evening', venue: 'Blue Room', ticketPrice: 49.99 });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

    const res = await book(userToken, { eventId: event.id, tickets: 3 });

    expect(res.status).toBe(201);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy).toHaveBeenCalledWith(user.email, {
      name: user.name,
      bookingId: res.body.booking.id,
      eventName: 'Jazz Evening',
      venue: 'Blue Room',
      startsAt: event.startsAt,
      tickets: 3,
      tierName: 'General',
      totalPrice: 149.97,
      manageUrl: 'http://localhost:5173/bookings',
    });
  });

  it.each([
    ['there are not enough seats', { seatsAvailable: 1 }],
    ['the event has already started', { startsAt: daysFromNow(-1) }],
  ])('sends nothing when the booking fails because %s', async (_label, overrides) => {
    const event = await createEventRecord(overrides);

    const res = await book(userToken, { eventId: event.id, tickets: 2 });

    expect(res.status).toBe(400);
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('still books (201) when the email cannot be sent, and logs the failure', async () => {
    confirmSpy.mockRejectedValue(new Error('SMTP connection refused'));
    const event = await createEventRecord({ seatsAvailable: 10 });

    const res = await book(userToken, { eventId: event.id, tickets: 2 });

    expect(res.status).toBe(201);
    expect(await seatsLeft(event.id)).toBe(8);
    await waitUntil(() => errorSpy.mock.calls.length > 0);
    expect(errorSpy).toHaveBeenCalled();
  });
});

/** The email is sent after the response, so its failure is logged a moment later. */
async function waitUntil(condition: () => boolean, timeoutMs = 1000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('waitUntil timed out');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('GET /api/bookings/me', () => {
  it("returns only the caller's bookings", async () => {
    const event = await createEventRecord({ seatsAvailable: 20 });
    const other = await loginAs('USER');
    const mine1 = await book(userToken, { eventId: event.id, tickets: 1 });
    const mine2 = await book(userToken, { eventId: event.id, tickets: 2 });
    await book(other.token, { eventId: event.id, tickets: 3 });

    const res = await myBookings(userToken);

    expect(res.status).toBe(200);
    const ids = res.body.bookings.map((b: { id: string }) => b.id).sort();
    expect(ids).toEqual([mine1.body.booking.id, mine2.body.booking.id].sort());
    expect(res.body.bookings.every((b: { userId: string }) => b.userId === userId)).toBe(true);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/bookings/me');

    expect(res.status).toBe(401);
  });
});

describe('PATCH /api/bookings/:id/cancel', () => {
  it('marks the booking cancelled and gives the seats back', async () => {
    const event = await createEventRecord({ seatsAvailable: 10 });
    const created = await book(userToken, { eventId: event.id, tickets: 3 });
    expect(await seatsLeft(event.id)).toBe(7);

    const res = await cancel(userToken, created.body.booking.id);

    expect(res.status).toBe(200);
    expect(res.body.booking).toMatchObject({
      id: created.body.booking.id,
      status: 'CANCELLED',
      cancelledAt: expect.any(String),
    });
    expect(await seatsLeft(event.id)).toBe(10);
  });

  it("returns 403 when cancelling another user's booking", async () => {
    const event = await createEventRecord({ seatsAvailable: 10 });
    const other = await loginAs('USER');
    const theirs = await book(other.token, { eventId: event.id, tickets: 2 });

    const res = await cancel(userToken, theirs.body.booking.id);

    expect(res.status).toBe(403);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: theirs.body.booking.id } });
    expect(stored.status).toBe('CONFIRMED');
    expect(await seatsLeft(event.id)).toBe(8);
  });

  it('returns 409 when cancelling twice, and does not give seats back twice', async () => {
    const event = await createEventRecord({ seatsAvailable: 10 });
    const created = await book(userToken, { eventId: event.id, tickets: 3 });
    await cancel(userToken, created.body.booking.id);

    const res = await cancel(userToken, created.body.booking.id);

    expect(res.status).toBe(409);
    expect(await seatsLeft(event.id)).toBe(10);
  });

  it('returns seats only once when the same booking is cancelled twice at the same time', async () => {
    const event = await createEventRecord({ seatsAvailable: 10 });
    const created = await book(userToken, { eventId: event.id, tickets: 3 });

    const results = await Promise.all([
      cancel(userToken, created.body.booking.id),
      cancel(userToken, created.body.booking.id),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await seatsLeft(event.id)).toBe(10);
  });

  it('returns 400 when the event has already started', async () => {
    const event = await createEventRecord({ seatsAvailable: 10 });
    const created = await book(userToken, { eventId: event.id, tickets: 3 });
    await prisma.event.update({ where: { id: event.id }, data: { startsAt: daysFromNow(-1) } });

    const res = await cancel(userToken, created.body.booking.id);

    expect(res.status).toBe(400);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: created.body.booking.id } });
    expect(stored.status).toBe('CONFIRMED');
    expect(await seatsLeft(event.id)).toBe(7);
  });

  it('returns 404 for a booking that does not exist', async () => {
    const res = await cancel(userToken, randomUUID());

    expect(res.status).toBe(404);
  });
});

describe('POST /api/events/:id/seats (add seats)', () => {
  let adminToken: string;

  beforeEach(async () => {
    ({ token: adminToken } = await loginAs('ADMIN'));
  });

  it('lets an admin add seats to an event', async () => {
    const event = await createEventRecord({ seatsAvailable: 10 });

    const res = await addSeats(adminToken, event.id, { seats: 5 });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ id: event.id, seatsAvailable: 15 });
    expect(await seatsLeft(event.id)).toBe(15);
  });

  it('returns 403 for a regular user', async () => {
    const event = await createEventRecord({ seatsAvailable: 10 });

    const res = await addSeats(userToken, event.id, { seats: 5 });

    expect(res.status).toBe(403);
    expect(await seatsLeft(event.id)).toBe(10);
  });

  it.each<[string, Record<string, unknown>]>([
    ['0 seats', { seats: 0 }],
    ['negative seats', { seats: -3 }],
    ['non-integer seats', { seats: 2.5 }],
    ['seats as a string', { seats: '5' }],
    ['missing seats', {}],
  ])('returns 400 for %s', async (_label, body) => {
    const event = await createEventRecord({ seatsAvailable: 10 });

    const res = await addSeats(adminToken, event.id, body);

    expect(res.status).toBe(400);
    expect(await seatsLeft(event.id)).toBe(10);
  });

  it('returns 404 for an event that does not exist', async () => {
    const res = await addSeats(adminToken, randomUUID(), { seats: 5 });

    expect(res.status).toBe(404);
  });
});

describe('GET /api/bookings (admin: all bookings)', () => {
  let adminToken: string;

  function listAll(token: string, query: Record<string, string | number> = {}) {
    return request(app).get('/api/bookings').set('Authorization', `Bearer ${token}`).query(query);
  }

  beforeEach(async () => {
    ({ token: adminToken } = await loginAs('ADMIN'));
  });

  it('returns bookings from every user, with user and event details', async () => {
    const event = await createEventRecord({ name: 'Rock Night', seatsAvailable: 20 });
    const other = await loginAs('USER');
    await book(userToken, { eventId: event.id, tickets: 1 });
    await book(other.token, { eventId: event.id, tickets: 2 });

    const res = await listAll(adminToken);

    expect(res.status).toBe(200);
    expect(res.body.bookings).toHaveLength(2);
    const owners = res.body.bookings.map((b: { user: { id: string } }) => b.user.id).sort();
    expect(owners).toEqual([userId, other.user.id].sort());
    expect(res.body.bookings[0].user).toEqual({
      id: expect.any(String),
      name: expect.any(String),
      email: expect.any(String),
    });
    expect(res.body.bookings[0].event).toMatchObject({ id: event.id, name: 'Rock Night' });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    expect(res.body.pagination).toEqual({ page: 1, pageSize: 20, total: 2, totalPages: 1 });
  });

  it('filters by eventId and by status', async () => {
    const first = await createEventRecord({ seatsAvailable: 20 });
    const second = await createEventRecord({ seatsAvailable: 20 });
    const a = await book(userToken, { eventId: first.id, tickets: 1 });
    await book(userToken, { eventId: first.id, tickets: 1 });
    await book(userToken, { eventId: second.id, tickets: 1 });
    await cancel(userToken, a.body.booking.id);

    const byEvent = await listAll(adminToken, { eventId: second.id });
    const cancelled = await listAll(adminToken, { status: 'CANCELLED' });
    const both = await listAll(adminToken, { eventId: first.id, status: 'CONFIRMED' });

    expect(byEvent.body.bookings.map((b: { eventId: string }) => b.eventId)).toEqual([second.id]);
    expect(cancelled.body.bookings.map((b: { id: string }) => b.id)).toEqual([a.body.booking.id]);
    expect(both.body.pagination.total).toBe(1);
  });

  it('paginates', async () => {
    const event = await createEventRecord({ seatsAvailable: 20 });
    for (let i = 0; i < 3; i++) await book(userToken, { eventId: event.id, tickets: 1 });

    const res = await listAll(adminToken, { page: 2, pageSize: 2 });

    expect(res.body.bookings).toHaveLength(1);
    expect(res.body.pagination).toEqual({ page: 2, pageSize: 2, total: 3, totalPages: 2 });
  });

  it('returns 403 for a regular user', async () => {
    const res = await listAll(userToken);

    expect(res.status).toBe(403);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/bookings');

    expect(res.status).toBe(401);
  });

  it.each<[string, Record<string, string | number>]>([
    ['unknown status', { status: 'PENDING' }],
    ['eventId that is not a UUID', { eventId: 'abc' }],
    ['page 0', { page: 0 }],
  ])('returns 400 for %s', async (_label, query) => {
    const res = await listAll(adminToken, query);

    expect(res.status).toBe(400);
  });
});

describe('ticket tiers', () => {
  it('books a tier: charges its price and takes seats from it and from the event total', async () => {
    const { event, advanced } = await createTieredEvent();

    const res = await book(userToken, { eventId: event.id, tierId: advanced.id, tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({ tierId: advanced.id, tickets: 2, totalPrice: 1998 });
    expect(await tierSeatsLeft(advanced.id)).toBe(38);
    expect(await seatsLeft(event.id)).toBe(140);
  });

  it('requires a tier when the event has more than one (400)', async () => {
    const { event } = await createTieredEvent();

    const res = await book(userToken, { eventId: event.id, tickets: 1 });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Choose a ticket tier');
    expect(await prisma.booking.count()).toBe(0);
  });

  it('uses the only tier when there is just one', async () => {
    const event = await createEventRecord({ ticketPrice: 300, seatsAvailable: 10 });

    const res = await book(userToken, { eventId: event.id, tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.booking.totalPrice).toBe(600);
    const tier = await prisma.ticketTier.findFirstOrThrow({ where: { eventId: event.id } });
    expect(res.body.booking.tierId).toBe(tier.id);
    expect(tier.seatsAvailable).toBe(8);
  });

  it("rejects a tier that belongs to another event (400)", async () => {
    const { event } = await createTieredEvent();
    const other = await createTieredEvent();

    const res = await book(userToken, { eventId: event.id, tierId: other.basic.id, tickets: 1 });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Ticket tier not found for this event');
  });

  it('refuses more tickets than the tier has left, even when other tiers have seats', async () => {
    const { event, vip } = await createTieredEvent();

    const res = await book(userToken, { eventId: event.id, tierId: vip.id, tickets: 3 });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Not enough seats available');
    expect(await tierSeatsLeft(vip.id)).toBe(2);
    expect(await seatsLeft(event.id)).toBe(142);
  });

  it('never oversells a tier under concurrent bookings', async () => {
    const { event, vip } = await createTieredEvent();
    const users = await Promise.all(Array.from({ length: 5 }, () => loginAs('USER')));

    const results = await Promise.all(
      users.map(({ token }) => book(token, { eventId: event.id, tierId: vip.id, tickets: 1 })),
    );

    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(await tierSeatsLeft(vip.id)).toBe(0);
    expect(await seatsLeft(event.id)).toBe(140);
  });

  it('cancelling returns the seats to the tier and to the event total', async () => {
    const { event, advanced } = await createTieredEvent();
    const booked = await book(userToken, { eventId: event.id, tierId: advanced.id, tickets: 4 });

    const res = await cancel(userToken, booked.body.booking.id);

    expect(res.status).toBe(200);
    expect(await tierSeatsLeft(advanced.id)).toBe(40);
    expect(await seatsLeft(event.id)).toBe(142);
  });

  it("shows the tier's name in my bookings and in the admin list", async () => {
    const { event, vip } = await createTieredEvent();
    await book(userToken, { eventId: event.id, tierId: vip.id, tickets: 1 });
    const { token: adminToken } = await loginAs('ADMIN');

    const mine = await myBookings(userToken);
    const all = await request(app).get('/api/bookings').set('Authorization', `Bearer ${adminToken}`);

    expect(mine.body.bookings[0].tier).toEqual({ id: vip.id, name: 'VIP' });
    expect(all.body.bookings[0].tier).toEqual({ id: vip.id, name: 'VIP' });
  });

  it('adds seats to one tier (tierId required when there are several)', async () => {
    const { token: adminToken } = await loginAs('ADMIN');
    const { event, vip } = await createTieredEvent();

    const withoutTier = await addSeats(adminToken, event.id, { seats: 5 });
    expect(withoutTier.status).toBe(400);
    expect(withoutTier.body.message).toBe('Choose a ticket tier');

    const res = await addSeats(adminToken, event.id, { seats: 5, tierId: vip.id });

    expect(res.status).toBe(200);
    expect(res.body.event.seatsAvailable).toBe(147);
    expect(res.body.event.tiers.find((t: { id: string }) => t.id === vip.id).seatsAvailable).toBe(7);
  });

  it("rejects adding seats to another event's tier (400)", async () => {
    const { token: adminToken } = await loginAs('ADMIN');
    const { event } = await createTieredEvent();
    const other = await createTieredEvent();

    const res = await addSeats(adminToken, event.id, { seats: 5, tierId: other.vip.id });

    expect(res.status).toBe(400);
    expect(await tierSeatsLeft(other.vip.id)).toBe(2);
  });
});
