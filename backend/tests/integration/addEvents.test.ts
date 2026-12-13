import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../src/app';
import { addEvents, parseEventsFile, type EventInput } from '../../scripts/add-events';
import { prisma, resetDb } from '../helpers/db';
import { createUser, PASSWORD } from '../helpers/auth';

const DAY_MS = 24 * 60 * 60 * 1000;

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function event(eventCode: string, overrides: Partial<EventInput> = {}): EventInput {
  return {
    eventCode,
    name: `Show ${eventCode}`,
    venue: 'Arena Hall',
    category: 'CONCERT',
    startsAt: daysFromNow(30),
    ticketPrice: 499,
    seatsAvailable: 100,
    ...overrides,
  };
}

let server: Server;
let apiUrl: string;
let admin: { email: string; password: string };

beforeAll(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

beforeEach(async () => {
  await resetDb();
  const user = await createUser('ADMIN');
  admin = { email: user.email, password: PASSWORD };
});

describe('addEvents', () => {
  it('logs in as the admin and creates every event', async () => {
    const results = await addEvents({ apiUrl, ...admin, events: [event('JAZZ-1'), event('ROCK-1')] });

    expect(results).toEqual([
      { eventCode: 'JAZZ-1', status: 'created' },
      { eventCode: 'ROCK-1', status: 'created' },
    ]);
    const saved = await prisma.event.findUniqueOrThrow({ where: { eventCode: 'JAZZ-1' } });
    expect(saved).toMatchObject({ name: 'Show JAZZ-1', venue: 'Arena Hall', category: 'CONCERT', seatsAvailable: 100 });
    expect(saved.ticketPrice.toNumber()).toBe(499);
  });

  it('skips events that already exist, so it is safe to run again', async () => {
    await addEvents({ apiUrl, ...admin, events: [event('JAZZ-1')] });

    const results = await addEvents({ apiUrl, ...admin, events: [event('JAZZ-1'), event('ROCK-1')] });

    expect(results).toEqual([
      { eventCode: 'JAZZ-1', status: 'exists' },
      { eventCode: 'ROCK-1', status: 'created' },
    ]);
    expect(await prisma.event.count()).toBe(2);
  });

  it('accepts the API URL with a trailing slash', async () => {
    const results = await addEvents({ apiUrl: `${apiUrl}/`, ...admin, events: [event('JAZZ-1')] });

    expect(results[0].status).toBe('created');
  });

  it('stops before creating anything when the login fails', async () => {
    await expect(
      addEvents({ apiUrl, email: admin.email, password: 'WrongPass123!', events: [event('JAZZ-1')] }),
    ).rejects.toThrow(/Login failed/);
    expect(await prisma.event.count()).toBe(0);
  });

  it('stops before creating anything when the account is not an admin', async () => {
    const user = await createUser('USER');

    await expect(
      addEvents({ apiUrl, email: user.email, password: PASSWORD, events: [event('JAZZ-1')] }),
    ).rejects.toThrow(/not an admin/);
    expect(await prisma.event.count()).toBe(0);
  });

  it('reports an event the server rejects and carries on with the rest', async () => {
    // addEvents sends what it is given (the file checks live in parseEventsFile), so a
    // price over the API's limit reaches the server and is rejected there.
    const results = await addEvents({
      apiUrl,
      ...admin,
      events: [event('BAD-1', { ticketPrice: 100_000_000 }), event('ROCK-1')],
    });

    expect(results[0]).toEqual({ eventCode: 'BAD-1', status: 'failed', message: expect.stringContaining('400') });
    expect(results[1]).toEqual({ eventCode: 'ROCK-1', status: 'created' });
  });
});

describe('addEvents with tiers and details', () => {
  it('creates events with tiers, a description and an image', async () => {
    const tiered = {
      eventCode: 'TIERED-1',
      name: 'Arena Show',
      venue: 'Arena Hall',
      category: 'CONCERT' as const,
      startsAt: daysFromNow(30),
      description: 'Two hours of live music.',
      imageUrl: 'https://images.example.com/show.jpg',
      tiers: [
        { name: 'Basic', price: 499, seatsAvailable: 100 },
        { name: 'VIP', price: 1999, seatsAvailable: 10, description: 'Front rows' },
      ],
    };

    const results = await addEvents({ apiUrl, ...admin, events: parseEventsFile(JSON.stringify([tiered])) });

    expect(results).toEqual([{ eventCode: 'TIERED-1', status: 'created' }]);
    const saved = await prisma.event.findUniqueOrThrow({
      where: { eventCode: 'TIERED-1' },
      include: { tiers: { orderBy: { sortOrder: 'asc' } } },
    });
    expect(saved.description).toBe('Two hours of live music.');
    expect(saved.tiers.map((t) => t.name)).toEqual(['Basic', 'VIP']);
  });
});

describe('addEvents with updateExisting', () => {
  it("updates an existing event's image and description instead of skipping it", async () => {
    await addEvents({ apiUrl, ...admin, events: [event('JAZZ-1')] });

    const results = await addEvents({
      apiUrl,
      ...admin,
      updateExisting: true,
      events: [
        event('JAZZ-1', { imageUrl: 'https://images.example.com/jazz.jpg', description: 'Live jazz.' }),
        event('ROCK-1'),
      ],
    });

    expect(results).toEqual([
      { eventCode: 'JAZZ-1', status: 'updated' },
      { eventCode: 'ROCK-1', status: 'created' },
    ]);
    const saved = await prisma.event.findUniqueOrThrow({ where: { eventCode: 'JAZZ-1' } });
    expect(saved).toMatchObject({ imageUrl: 'https://images.example.com/jazz.jpg', description: 'Live jazz.' });
    expect(await prisma.event.count()).toBe(2);
  });

  it('leaves prices, seats and tiers of an existing event alone', async () => {
    await addEvents({ apiUrl, ...admin, events: [event('JAZZ-1', { ticketPrice: 499, seatsAvailable: 100 })] });

    await addEvents({
      apiUrl,
      ...admin,
      updateExisting: true,
      events: [event('JAZZ-1', { ticketPrice: 999, seatsAvailable: 5, description: 'Now with text.' })],
    });

    const saved = await prisma.event.findUniqueOrThrow({ where: { eventCode: 'JAZZ-1' }, include: { tiers: true } });
    expect(saved.ticketPrice.toNumber()).toBe(499);
    expect(saved.seatsAvailable).toBe(100);
    expect(saved.tiers).toHaveLength(1);
    expect(saved.description).toBe('Now with text.');
  });
});

describe('parseEventsFile', () => {
  it('reads a JSON array of events', () => {
    const events = [event('JAZZ-1'), event('ROCK-1')];

    expect(parseEventsFile(JSON.stringify(events))).toEqual(events);
  });

  it('rejects text that is not JSON', () => {
    expect(() => parseEventsFile('{ nope')).toThrow(/not valid JSON/);
  });

  it('rejects JSON that is not a list', () => {
    expect(() => parseEventsFile(JSON.stringify(event('JAZZ-1')))).toThrow(/list of events/);
  });

  it('names the event and field that is wrong', () => {
    const file = JSON.stringify([event('JAZZ-1'), event('ROCK-1', { category: 'OPERA' as never })]);

    expect(() => parseEventsFile(file)).toThrow(/event 2 \(ROCK-1\).*category/s);
  });

  it('requires a time zone in startsAt, so times are never guessed', () => {
    const file = JSON.stringify([event('JAZZ-1', { startsAt: '2027-02-14T19:30:00' })]);

    expect(() => parseEventsFile(file)).toThrow(/event 1 \(JAZZ-1\).*startsAt/s);
  });

  it('rejects the same eventCode twice in one file', () => {
    const file = JSON.stringify([event('JAZZ-1'), event('JAZZ-1')]);

    expect(() => parseEventsFile(file)).toThrow(/JAZZ-1.*more than once/);
  });

  it('rejects an empty list', () => {
    expect(() => parseEventsFile('[]')).toThrow(/no events/);
  });
});
