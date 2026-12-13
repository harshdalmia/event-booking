import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../../src/app';
import { mailer } from '../../src/services/mailer';
import { prisma, resetDb } from '../helpers/db';
import { createUser, loginAs, PASSWORD } from '../helpers/auth';

const NEW_PASSWORD = 'BrandNewPass456!';
const secret = process.env.JWT_SECRET!;

let sendSpy: jest.SpiedFunction<typeof mailer.sendPasswordReset>;

function me(token: string) {
  return request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
}

function myBookings(token: string) {
  return request(app).get('/api/bookings/me').set('Authorization', `Bearer ${token}`);
}

/** Admin-only route. */
function allBookings(token: string) {
  return request(app).get('/api/bookings').set('Authorization', `Bearer ${token}`);
}

async function login(email: string, password: string): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.token;
}

/** Runs the whole forgot/reset flow through the API. */
async function resetPasswordOf(email: string, password = NEW_PASSWORD) {
  await request(app).post('/api/auth/forgot-password').send({ email });
  const [, resetUrl] = sendSpy.mock.calls.at(-1)!;
  const token = new URL(resetUrl).searchParams.get('token');
  return request(app).post('/api/auth/reset-password').send({ token, password });
}

beforeEach(async () => {
  await resetDb();
  sendSpy = jest.spyOn(mailer, 'sendPasswordReset').mockResolvedValue();
});

afterEach(() => {
  sendSpy.mockRestore();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('sessions after a password reset', () => {
  it('a token from before the reset stops working everywhere', async () => {
    const { user, token } = await loginAs('USER');
    expect((await me(token)).status).toBe(200);

    expect((await resetPasswordOf(user.email)).status).toBe(200);

    const res = await me(token);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
    expect((await myBookings(token)).status).toBe(401);
  });

  it('logs out every session, not just one', async () => {
    const user = await createUser();
    const laptop = await login(user.email, PASSWORD);
    const phone = await login(user.email, PASSWORD);

    await resetPasswordOf(user.email);

    expect((await me(laptop)).status).toBe(401);
    expect((await me(phone)).status).toBe(401);
  });

  it('a login with the new password works', async () => {
    const user = await createUser();
    await resetPasswordOf(user.email);

    const token = await login(user.email, NEW_PASSWORD);

    expect((await me(token)).status).toBe(200);
  });

  it('a failed reset (bad link) logs nobody out', async () => {
    const { token } = await loginAs('USER');

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'f'.repeat(64), password: NEW_PASSWORD });

    expect(res.status).toBe(400);
    expect((await me(token)).status).toBe(200);
  });
});

describe('sessions after a role change', () => {
  it('a demoted admin loses admin access at once, with the same token', async () => {
    const { user, token } = await loginAs('ADMIN');
    expect((await allBookings(token)).status).toBe(200);

    await prisma.user.update({ where: { id: user.id }, data: { role: 'USER' } });

    expect((await allBookings(token)).status).toBe(403);
    expect((await me(token)).status).toBe(200);
  });

  it('a promoted user gets admin access at once, with the same token', async () => {
    const { user, token } = await loginAs('USER');
    expect((await allBookings(token)).status).toBe(403);

    await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });

    expect((await allBookings(token)).status).toBe(200);
  });
});

describe('tokens that do not match the user', () => {
  it('rejects the token of a deleted user', async () => {
    const { user, token } = await loginAs('USER');

    await prisma.user.delete({ where: { id: user.id } });

    expect((await myBookings(token)).status).toBe(401);
  });

  it('rejects a token whose version is not the current one', async () => {
    const user = await createUser();
    const stale = jwt.sign({ ver: 1 }, secret, { subject: user.id, expiresIn: '1h' });

    expect((await me(stale)).status).toBe(401);
  });

  it('accepts a token with the current version', async () => {
    const user = await createUser();
    const current = jwt.sign({ ver: 0 }, secret, { subject: user.id, expiresIn: '1h' });

    expect((await me(current)).status).toBe(200);
  });

  it('rejects a token issued before versions existed', async () => {
    const user = await createUser();
    const legacy = jwt.sign({ role: 'USER' }, secret, { subject: user.id, expiresIn: '1h' });

    expect((await me(legacy)).status).toBe(401);
  });
});
