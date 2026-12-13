import {
  addSeatsSchema,
  createEventSchema,
  listEventsQuerySchema,
  updateEventSchema,
} from '../../src/modules/events/events.schemas';

const valid = {
  eventCode: 'TECH-2027',
  name: 'Tech Conference',
  venue: 'Convention Center',
  category: 'CONFERENCE',
  startsAt: '2027-06-01T09:00:00.000Z',
  ticketPrice: 49.99,
  seatsAvailable: 100,
};

describe('createEventSchema', () => {
  it('turns startsAt into a Date', () => {
    const result = createEventSchema.parse(valid);

    expect(result.startsAt).toBeInstanceOf(Date);
    expect(result.startsAt.toISOString()).toBe(valid.startsAt);
  });

  it('accepts a free event with zero seats left', () => {
    expect(createEventSchema.safeParse({ ...valid, ticketPrice: 0, seatsAvailable: 0 }).success).toBe(true);
  });

  it.each([
    ['negative price', { ticketPrice: -1 }],
    ['price as a string', { ticketPrice: '49.99' }],
    ['negative seats', { seatsAvailable: -1 }],
    ['non-integer seats', { seatsAvailable: 1.5 }],
    ['unknown category', { category: 'PARTY' }],
    ['date without a time', { startsAt: '2027-06-01' }],
    ['blank event code', { eventCode: '  ' }],
  ])('rejects %s', (_label, overrides) => {
    expect(createEventSchema.safeParse({ ...valid, ...overrides }).success).toBe(false);
  });
});

describe('updateEventSchema', () => {
  it('accepts a partial update', () => {
    expect(updateEventSchema.parse({ name: 'Renamed' })).toEqual({ name: 'Renamed' });
  });

  it('rejects seatsAvailable, which only changes through bookings and add seats', () => {
    expect(updateEventSchema.safeParse({ seatsAvailable: 5 }).success).toBe(false);
  });

  it('still validates the fields that are sent', () => {
    expect(updateEventSchema.safeParse({ ticketPrice: -5 }).success).toBe(false);
  });
});

describe('listEventsQuerySchema', () => {
  it('accepts an empty query and fills in the defaults (upcoming, page 1, 20 per page)', () => {
    expect(listEventsQuerySchema.parse({})).toEqual({ period: 'upcoming', page: 1, pageSize: 20 });
  });

  it('rejects an unknown period', () => {
    expect(listEventsQuerySchema.safeParse({ period: 'someday' }).success).toBe(false);
  });

  it('coerces price strings from the query string into numbers', () => {
    expect(listEventsQuerySchema.parse({ minPrice: '10', maxPrice: '20.5' })).toMatchObject({
      minPrice: 10,
      maxPrice: 20.5,
    });
  });

  it('treats a plain `to` date as the end of that day', () => {
    const { to } = listEventsQuerySchema.parse({ to: '2027-01-31' });

    expect(to?.toISOString()).toBe('2027-01-31T23:59:59.999Z');
  });

  it('allows equal min and max price, and equal from and to', () => {
    const result = listEventsQuerySchema.safeParse({
      minPrice: '50',
      maxPrice: '50',
      from: '2027-01-01T00:00:00Z',
      to: '2027-01-01T00:00:00Z',
    });

    expect(result.success).toBe(true);
  });

  it.each([
    ['min price above max price', { minPrice: '100', maxPrice: '50' }],
    ['from after to', { from: '2027-02-01', to: '2027-01-01' }],
    ['non-numeric price', { maxPrice: 'cheap' }],
    ['negative price', { minPrice: '-1' }],
    ['unparseable date', { from: 'tomorrow' }],
    ['unknown category', { category: 'PARTY' }],
  ])('rejects %s', (_label, query) => {
    expect(listEventsQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('addSeatsSchema', () => {
  it('accepts a positive integer', () => {
    expect(addSeatsSchema.parse({ seats: 5 })).toEqual({ seats: 5 });
  });

  it.each([0, -1, 2.5, '5', undefined])('rejects %p', (seats) => {
    expect(addSeatsSchema.safeParse({ seats }).success).toBe(false);
  });
});
