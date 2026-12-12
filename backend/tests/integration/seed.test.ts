import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../../src/app';
import { seedAdmin } from '../../prisma/seed';
import { prisma, resetDb } from '../helpers/db';

const admin = { name: 'Site Admin', email: 'Admin@Example.com', password: 'AdminPass123!' };

function login(email: string, password: string) {
  return request(app).post('/api/auth/login').send({ email, password });
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('seedAdmin', () => {
  it('creates an admin who can log in and use admin routes', async () => {
    await seedAdmin(prisma, admin);

    const res = await login('admin@example.com', admin.password);
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('ADMIN');
    expect((jwt.decode(res.body.token) as jwt.JwtPayload).role).toBe('ADMIN');

    const created = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${res.body.token}`)
      .send({
        eventCode: 'SEED-1',
        name: 'Seeded',
        venue: 'Hall',
        category: 'CONCERT',
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        ticketPrice: 10,
        seatsAvailable: 5,
      });
    expect(created.status).toBe(201);
  });

  it('is safe to run twice: no duplicate, and the existing password is kept', async () => {
    await seedAdmin(prisma, admin);
    await seedAdmin(prisma, { ...admin, password: 'SomethingElse123!' });

    expect(await prisma.user.count()).toBe(1);
    expect((await login(admin.email, admin.password)).status).toBe(200);
  });

  it('promotes an existing account with the admin email to ADMIN', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Early bird', email: 'admin@example.com', password: 'EarlyBird123!' });

    await seedAdmin(prisma, admin);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@example.com' } });
    expect(stored.role).toBe('ADMIN');
  });
});
