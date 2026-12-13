import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { app } from '../../src/app';
import { prisma, resetDb } from '../helpers/db';
import { createUser, loginAs } from '../helpers/auth';

const DAY_MS = 24 * 60 * 60 * 1000;

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function eventPayload(overrides: Record<string, unknown> = {}) {
  return {
    eventCode: 'TECH-2027',
    name: 'Tech Conference',
    venue: 'Convention Center',
    category: 'CONFERENCE',
    startsAt: daysFromNow(30),
    ticketPrice: 49.99,
    seatsAvailable: 100,
    ...overrides,
  };
}

let adminToken: string;

function createEvent(body: Record<string, unknown> = eventPayload()) {
  return request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send(body);
}

function updateEvent(id: string, body: Record<string, unknown>) {
  return request(app).patch(`/api/events/${id}`).set('Authorization', `Bearer ${adminToken}`).send(body);
}

function deleteEvent(id: string) {
  return request(app).delete(`/api/events/${id}`).set('Authorization', `Bearer ${adminToken}`);
}

function listEvents(query: Record<string, string | number> = {}) {
  return request(app).get('/api/events').query(query);
}

function codesOf(res: request.Response): string[] {
  return res.body.events.map((e: { eventCode: string }) => e.eventCode);
}

beforeEach(async () => {
  await resetDb();
  ({ token: adminToken } = await loginAs('ADMIN'));
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/events (create)', () => {
  it('lets an admin create an event and returns 201', async () => {
    const payload = eventPayload();

    const res = await createEvent(payload);

    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      id: expect.any(String),
      eventCode: payload.eventCode,
      name: payload.name,
      venue: payload.venue,
      category: payload.category,
      startsAt: payload.startsAt,
      ticketPrice: payload.ticketPrice,
      seatsAvailable: payload.seatsAvailable,
    });
    expect(await prisma.event.count()).toBe(1);
  });

  it('returns 409 when the event code already exists', async () => {
    await createEvent();

    const res = await createEvent(eventPayload({ name: 'Different name' }));

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/event code/i);
    expect(await prisma.event.count()).toBe(1);
  });

  it.each([
    ['missing eventCode', { eventCode: undefined }],
    ['missing name', { name: undefined }],
    ['missing venue', { venue: undefined }],
    ['missing startsAt', { startsAt: undefined }],
    ['missing category', { category: undefined }],
    ['missing ticketPrice', { ticketPrice: undefined }],
    ['missing seatsAvailable', { seatsAvailable: undefined }],
    ['negative price', { ticketPrice: -1 }],
    ['negative seats', { seatsAvailable: -5 }],
    ['non-integer seats', { seatsAvailable: 10.5 }],
    ['unknown category', { category: 'PARTY' }],
    ['invalid date', { startsAt: 'not-a-date' }],
  ])('returns 400 for %s', async (_label, overrides) => {
    const res = await createEvent(eventPayload(overrides));

    expect(res.status).toBe(400);
    expect(await prisma.event.count()).toBe(0);
  });
});

describe('PATCH /api/events/:id (update)', () => {
  it('returns 409 when changing the code to one another event already uses', async () => {
    await createEvent(eventPayload({ eventCode: 'TAKEN-1' }));
    const mine = await createEvent(eventPayload({ eventCode: 'MINE-1' }));

    const res = await updateEvent(mine.body.event.id, { eventCode: 'TAKEN-1' });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/event code/i);
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: mine.body.event.id } });
    expect(stored.eventCode).toBe('MINE-1');
  });

  it("allows keeping the event's own code", async () => {
    const created = await createEvent(eventPayload({ eventCode: 'MINE-1' }));

    const res = await updateEvent(created.body.event.id, { eventCode: 'MINE-1', name: 'Renamed' });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ eventCode: 'MINE-1', name: 'Renamed' });
  });

  it.each([
    ['negative price', { ticketPrice: -10 }],
    ['negative seats', { seatsAvailable: -1 }],
    ['unknown category', { category: 'PARTY' }],
  ])('returns 400 for %s', async (_label, body) => {
    const created = await createEvent();

    const res = await updateEvent(created.body.event.id, body);

    expect(res.status).toBe(400);
  });

  it('returns 404 for an event that does not exist', async () => {
    const res = await updateEvent(randomUUID(), { name: 'Ghost' });

    expect(res.status).toBe(404);
  });
});

describe('GET /api/events (list)', () => {
  it('returns only future events, sorted by date ascending', async () => {
    await createEvent(eventPayload({ eventCode: 'LATER', startsAt: daysFromNow(20) }));
    await createEvent(eventPayload({ eventCode: 'SOONEST', startsAt: daysFromNow(2) }));
    await createEvent(eventPayload({ eventCode: 'MIDDLE', startsAt: daysFromNow(10) }));
    await createEvent(eventPayload({ eventCode: 'PAST', startsAt: daysFromNow(5) }));
    await prisma.event.update({ where: { eventCode: 'PAST' }, data: { startsAt: new Date(daysFromNow(-1)) } });

    const res = await listEvents();

    expect(res.status).toBe(200);
    expect(codesOf(res)).toEqual(['SOONEST', 'MIDDLE', 'LATER']);
  });
});

describe('GET /api/events (search filters)', () => {
  // Listed here in date order, which is also the expected result order.
  const fixtures = [
    { eventCode: 'ROCK-1', name: 'Rock Night', venue: 'Arena Hall', category: 'CONCERT', days: 10, ticketPrice: 30 },
    { eventCode: 'JS-CONF', name: 'JavaScript Conference', venue: 'Convention Center', category: 'CONFERENCE', days: 20, ticketPrice: 150 },
    { eventCode: 'JAZZ-1', name: 'Jazz Evening', venue: 'Arena Hall', category: 'CONCERT', days: 40, ticketPrice: 60 },
    { eventCode: 'FOOT-1', name: 'Football Final', venue: 'City Stadium', category: 'SPORTS', days: 60, ticketPrice: 90 },
  ];

  beforeEach(async () => {
    for (const { days, ...rest } of fixtures) {
      const res = await createEvent(eventPayload({ ...rest, startsAt: daysFromNow(days) }));
      expect(res.status).toBe(201);
    }
  });

  it.each<[string, Record<string, string | number>, string[]]>([
    ['name (partial, case-insensitive)', { name: 'CONF' }, ['JS-CONF']],
    ['name matching mid-word', { name: 'ight' }, ['ROCK-1']],
    ['venue', { venue: 'arena' }, ['ROCK-1', 'JAZZ-1']],
    ['category', { category: 'CONCERT' }, ['ROCK-1', 'JAZZ-1']],
    ['date range', { from: daysFromNow(15), to: daysFromNow(45) }, ['JS-CONF', 'JAZZ-1']],
    ['date from only', { from: daysFromNow(50) }, ['FOOT-1']],
    ['date to only', { to: daysFromNow(15) }, ['ROCK-1']],
    ['price range (inclusive)', { minPrice: 60, maxPrice: 90 }, ['JAZZ-1', 'FOOT-1']],
    ['min price only', { minPrice: 100 }, ['JS-CONF']],
    ['max price only', { maxPrice: 30 }, ['ROCK-1']],
  ])('filters by %s', async (_label, query, expected) => {
    const res = await listEvents(query);

    expect(res.status).toBe(200);
    expect(codesOf(res)).toEqual(expected);
  });

  it.each<[string, Record<string, string | number>, string[]]>([
    ['category + venue + max price', { category: 'CONCERT', venue: 'arena', maxPrice: 50 }, ['ROCK-1']],
    ['category + date from', { category: 'CONCERT', from: daysFromNow(30) }, ['JAZZ-1']],
    ['name + price range', { name: 'f', minPrice: 80, maxPrice: 200 }, ['JS-CONF', 'FOOT-1']],
    ['filters with no overlap', { category: 'SPORTS', venue: 'arena' }, []],
  ])('combines filters: %s', async (_label, query, expected) => {
    const res = await listEvents(query);

    expect(res.status).toBe(200);
    expect(codesOf(res)).toEqual(expected);
  });

  it.each<[string, Record<string, string | number>]>([
    ['min price above max price', { minPrice: 100, maxPrice: 50 }],
    ['from date after to date', { from: daysFromNow(30), to: daysFromNow(10) }],
    ['non-numeric price', { minPrice: 'cheap' }],
    ['negative price', { minPrice: -5 }],
    ['invalid date', { from: 'yesterday' }],
    ['unknown category', { category: 'PARTY' }],
  ])('returns 400 for %s', async (_label, query) => {
    const res = await listEvents(query);

    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/events/:id', () => {
  it('deletes an event with no bookings and returns 204', async () => {
    const created = await createEvent();

    const res = await deleteEvent(created.body.event.id);

    expect(res.status).toBe(204);
    expect(await prisma.event.count()).toBe(0);
  });

  it('returns 404 for an event that does not exist', async () => {
    const res = await deleteEvent(randomUUID());

    expect(res.status).toBe(404);
  });

  it('returns 409 when the event has confirmed bookings', async () => {
    const created = await createEvent();
    const user = await createUser('USER');
    await prisma.booking.create({
      data: { userId: user.id, eventId: created.body.event.id, tickets: 2, totalPrice: 99.98, status: 'CONFIRMED' },
    });

    const res = await deleteEvent(created.body.event.id);

    expect(res.status).toBe(409);
    expect(await prisma.event.count()).toBe(1);
  });

  it('allows deleting when only cancelled bookings exist', async () => {
    const created = await createEvent();
    const user = await createUser('USER');
    await prisma.booking.create({
      data: { userId: user.id, eventId: created.body.event.id, tickets: 2, totalPrice: 99.98, status: 'CANCELLED', cancelledAt: new Date() },
    });

    const res = await deleteEvent(created.body.event.id);

    expect(res.status).toBe(204);
    expect(await prisma.event.count()).toBe(0);
  });
});

describe('GET /api/events/:id', () => {
  it('returns a single event', async () => {
    const created = await createEvent();

    const res = await request(app).get(`/api/events/${created.body.event.id}`);

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      id: created.body.event.id,
      eventCode: 'TECH-2027',
      ticketPrice: 49.99,
      seatsAvailable: 100,
    });
  });

  it.each([
    ['an unknown id', randomUUID()],
    ['an id that is not a UUID', 'not-a-uuid'],
  ])('returns 404 for %s', async (_label, id) => {
    const res = await request(app).get(`/api/events/${id}`);

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/events/:id cannot set seats directly', () => {
  it('returns 400 for seatsAvailable and leaves seats unchanged (use add seats instead)', async () => {
    const created = await createEvent(eventPayload({ seatsAvailable: 100 }));

    const res = await updateEvent(created.body.event.id, { seatsAvailable: 5 });

    expect(res.status).toBe(400);
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: created.body.event.id } });
    expect(stored.seatsAvailable).toBe(100);
  });
});

describe('GET /api/events (pagination)', () => {
  beforeEach(async () => {
    for (let day = 1; day <= 5; day++) {
      await createEvent(
        eventPayload({
          eventCode: `P${day}`,
          startsAt: daysFromNow(day),
          category: day <= 2 ? 'CONCERT' : 'CONFERENCE',
        }),
      );
    }
  });

  it('returns page metadata with defaults (page 1, 20 per page)', async () => {
    const res = await listEvents();

    expect(res.status).toBe(200);
    expect(codesOf(res)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5']);
    expect(res.body.pagination).toEqual({ page: 1, pageSize: 20, total: 5, totalPages: 1 });
  });

  it('pages through results in date order', async () => {
    const res = await listEvents({ page: 2, pageSize: 2 });

    expect(codesOf(res)).toEqual(['P3', 'P4']);
    expect(res.body.pagination).toEqual({ page: 2, pageSize: 2, total: 5, totalPages: 3 });
  });

  it('returns an empty page past the end', async () => {
    const res = await listEvents({ page: 4, pageSize: 2 });

    expect(res.status).toBe(200);
    expect(codesOf(res)).toEqual([]);
    expect(res.body.pagination.total).toBe(5);
  });

  it('counts only the events that match the filters', async () => {
    const res = await listEvents({ category: 'CONCERT', pageSize: 1 });

    expect(codesOf(res)).toEqual(['P1']);
    expect(res.body.pagination).toEqual({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
  });

  it.each<[string, Record<string, string | number>]>([
    ['page 0', { page: 0 }],
    ['negative page', { page: -1 }],
    ['non-integer page', { page: 1.5 }],
    ['non-numeric page', { page: 'abc' }],
    ['pageSize 0', { pageSize: 0 }],
    ['pageSize above 100', { pageSize: 101 }],
  ])('returns 400 for %s', async (_label, query) => {
    const res = await listEvents(query);

    expect(res.status).toBe(400);
  });
});

describe('GET /api/events/search', () => {
  const fixtures = [
    { eventCode: 'ROCK-1', name: 'Rock Night', venue: 'Arena Hall', category: 'CONCERT', days: 10 },
    { eventCode: 'JS-CONF', name: 'JavaScript Conference', venue: 'Convention Center', category: 'CONFERENCE', days: 20 },
    { eventCode: 'FOOT-1', name: 'Football Final', venue: 'City Stadium', category: 'SPORTS', days: 30 },
  ];

  function search(query: Record<string, string | number>) {
    return request(app).get('/api/events/search').query(query);
  }

  beforeEach(async () => {
    for (const { days, ...rest } of fixtures) {
      await createEvent(eventPayload({ ...rest, startsAt: daysFromNow(days) }));
    }
  });

  it.each<[string, string, string[]]>([
    ['name', 'javascript', ['JS-CONF']],
    ['venue', 'STADIUM', ['FOOT-1']],
    ['event code', 'rock-1', ['ROCK-1']],
    ['several fields at once', 'c', ['ROCK-1', 'JS-CONF', 'FOOT-1']],
    ['nothing', 'opera', []],
  ])('matches q against %s, case-insensitively', async (_label, q, expected) => {
    const res = await search({ q });

    expect(res.status).toBe(200);
    expect(codesOf(res)).toEqual(expected);
  });

  it('combines q with the other filters and paginates', async () => {
    const res = await search({ q: 'c', category: 'CONCERT', pageSize: 5 });

    expect(codesOf(res)).toEqual(['ROCK-1']);
    expect(res.body.pagination).toEqual({ page: 1, pageSize: 5, total: 1, totalPages: 1 });
  });

  it('only returns future events', async () => {
    await prisma.event.update({ where: { eventCode: 'ROCK-1' }, data: { startsAt: new Date(daysFromNow(-1)) } });

    const res = await search({ q: 'rock' });

    expect(codesOf(res)).toEqual([]);
  });

  it.each<[string, Record<string, string>]>([
    ['missing q', {}],
    ['blank q', { q: '   ' }],
  ])('returns 400 for %s', async (_label, query) => {
    const res = await search(query);

    expect(res.status).toBe(400);
  });
});

describe('GET /api/events?period=past (admin only)', () => {
  function listPast(token: string | undefined, query: Record<string, string | number> = {}) {
    const req = request(app).get('/api/events').query({ period: 'past', ...query });
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  }

  beforeEach(async () => {
    // Created as future events, then moved into the past (the API won't create past events).
    const fixtures = [
      { eventCode: 'LONG-AGO', category: 'CONCERT', daysAgo: 30 },
      { eventCode: 'RECENT', category: 'SPORTS', daysAgo: 1 },
      { eventCode: 'LAST-WEEK', category: 'CONCERT', daysAgo: 7 },
    ];
    for (const { daysAgo, ...rest } of fixtures) {
      await createEvent(eventPayload({ ...rest, startsAt: daysFromNow(5) }));
      await prisma.event.update({
        where: { eventCode: rest.eventCode },
        data: { startsAt: new Date(daysFromNow(-daysAgo)) },
      });
    }
    await createEvent(eventPayload({ eventCode: 'UPCOMING', startsAt: daysFromNow(3) }));
  });

  it('lists only past events, most recent first', async () => {
    const res = await listPast(adminToken);

    expect(res.status).toBe(200);
    expect(codesOf(res)).toEqual(['RECENT', 'LAST-WEEK', 'LONG-AGO']);
    expect(res.body.pagination.total).toBe(3);
  });

  it('still applies filters and pagination', async () => {
    const res = await listPast(adminToken, { category: 'CONCERT', pageSize: 1 });

    expect(codesOf(res)).toEqual(['LAST-WEEK']);
    expect(res.body.pagination).toEqual({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
  });

  it('keeps the default list to upcoming events, also when asked explicitly', async () => {
    const byDefault = await listEvents();
    const explicit = await listEvents({ period: 'upcoming' });

    expect(codesOf(byDefault)).toEqual(['UPCOMING']);
    expect(codesOf(explicit)).toEqual(['UPCOMING']);
  });

  it('returns 401 without a token', async () => {
    const res = await listPast(undefined);

    expect(res.status).toBe(401);
  });

  it('returns 403 for a regular user', async () => {
    const { token } = await loginAs('USER');

    const res = await listPast(token);

    expect(res.status).toBe(403);
  });

  it('returns 400 for an unknown period', async () => {
    const res = await listEvents({ period: 'someday' });

    expect(res.status).toBe(400);
  });
});

describe('event images (imageUrl)', () => {
  const IMAGE = 'https://images.example.com/rock-night.jpg';

  it('stores an https image URL and returns it', async () => {
    const res = await createEvent(eventPayload({ imageUrl: IMAGE }));

    expect(res.status).toBe(201);
    expect(res.body.event.imageUrl).toBe(IMAGE);
    const detail = await request(app).get(`/api/events/${res.body.event.id}`);
    expect(detail.body.event.imageUrl).toBe(IMAGE);
    expect((await listEvents()).body.events[0].imageUrl).toBe(IMAGE);
  });

  it('is optional: an event without one has imageUrl null', async () => {
    const res = await createEvent(eventPayload());

    expect(res.status).toBe(201);
    expect(res.body.event.imageUrl).toBeNull();
  });

  it.each([
    ['an http:// URL (would be blocked as mixed content)', 'http://images.example.com/a.jpg'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['text that is not a URL', 'not a url'],
    ['a URL over 2000 characters', `https://images.example.com/${'a'.repeat(2000)}.jpg`],
  ])('rejects %s', async (_label, imageUrl) => {
    const res = await createEvent(eventPayload({ imageUrl }));

    expect(res.status).toBe(400);
    expect(await prisma.event.count()).toBe(0);
  });

  it('can be set, changed and removed (null) on update', async () => {
    const { body } = await createEvent(eventPayload());

    const set = await updateEvent(body.event.id, { imageUrl: IMAGE });
    expect(set.status).toBe(200);
    expect(set.body.event.imageUrl).toBe(IMAGE);

    const cleared = await updateEvent(body.event.id, { imageUrl: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.event.imageUrl).toBeNull();
  });
});
