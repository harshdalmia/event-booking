import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { app } from '../../src/app';
import { prisma, resetDb } from '../helpers/db';

const validUser = {
  name: 'Jane Doe',
  email: 'jane@example.com',
  password: 'Password123!',
};

function register(body: Record<string, unknown> = validUser) {
  return request(app).post('/api/auth/register').send(body);
}

function login(body: { email: string; password: string }) {
  return request(app).post('/api/auth/login').send(body);
}

async function registerAndLogin(user = validUser): Promise<string> {
  await register(user);
  const res = await login({ email: user.email, password: user.password });
  return res.body.token;
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/auth/register', () => {
  it('creates the user and never returns the password hash', async () => {
    const res = await register();

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      id: expect.any(String),
      name: validUser.name,
      email: validUser.email,
      role: 'USER',
    });

    const raw = JSON.stringify(res.body);
    expect(raw).not.toMatch(/password/i);
    expect(raw).not.toContain(validUser.password);

    const stored = await prisma.user.findUnique({ where: { email: validUser.email } });
    expect(stored).not.toBeNull();
    expect(stored!.passwordHash).not.toBe(validUser.password);
    expect(await bcrypt.compare(validUser.password, stored!.passwordHash)).toBe(true);
  });

  it('ignores a role in the body, so nobody can register as admin', async () => {
    const res = await register({ ...validUser, role: 'ADMIN' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('USER');
    const stored = await prisma.user.findUniqueOrThrow({ where: { email: validUser.email } });
    expect(stored.role).toBe('USER');

    const loginRes = await login({ email: validUser.email, password: validUser.password });
    const payload = jwt.decode(loginRes.body.token) as jwt.JwtPayload;
    expect(payload.role).toBe('USER');
  });

  it('returns 409 when the email is already registered', async () => {
    await register();

    const res = await register({ ...validUser, name: 'Someone Else' });

    expect(res.status).toBe(409);
    expect(res.body.message).toEqual(expect.any(String));
  });

  it.each([
    ['invalid email', { ...validUser, email: 'not-an-email' }],
    ['short password', { ...validUser, password: 'short' }],
    ['missing email', { name: validUser.name, password: validUser.password }],
    ['missing password', { name: validUser.name, email: validUser.email }],
  ])('returns 400 for %s', async (_label, body) => {
    const res = await register(body);

    expect(res.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await register();
  });

  it('returns a JWT for valid credentials', async () => {
    const res = await login({ email: validUser.email, password: validUser.password });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.token.split('.')).toHaveLength(3);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    const payload = jwt.verify(res.body.token, process.env.JWT_SECRET!) as jwt.JwtPayload;
    expect(payload.sub).toEqual(expect.any(String));
    expect(payload.role).toBe('USER');
  });

  it('returns 401 with the same message for a wrong password and an unknown email', async () => {
    const wrongPassword = await login({ email: validUser.email, password: 'WrongPassword1!' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: validUser.password });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toEqual(expect.any(String));
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
    expect(wrongPassword.body.token).toBeUndefined();
    expect(unknownEmail.body.token).toBeUndefined();
  });
});

describe('protected routes (GET /api/auth/me)', () => {
  it('returns the current user with a valid token', async () => {
    const token = await registerAndLogin();

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: validUser.email, role: 'USER' });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
  });

  it('returns 401 with an expired token', async () => {
    await register();
    const user = await prisma.user.findUniqueOrThrow({ where: { email: validUser.email } });
    const expired = jwt.sign(
      { sub: user.id, role: user.role, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET!,
    );

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);

    expect(res.status).toBe(401);
  });

  it.each([
    ['a malformed token', 'Bearer not.a.jwt'],
    ['a token signed with the wrong secret', `Bearer ${jwt.sign({ sub: 'x', role: 'USER' }, 'wrong-secret')}`],
    ['a non-Bearer scheme', 'Basic abc123'],
  ])('returns 401 with %s', async (_label, header) => {
    const res = await request(app).get('/api/auth/me').set('Authorization', header);

    expect(res.status).toBe(401);
  });
});

describe('admin routes', () => {
  it.each([
    ['no token', undefined],
    ['an invalid token', 'Bearer not.a.jwt'],
  ])('returns 401 with %s (POST /api/events)', async (_label, header) => {
    const req = request(app).post('/api/events').send({});
    const res = header ? await req.set('Authorization', header) : await req;

    expect(res.status).toBe(401);
  });

  it('returns 403 when a regular user hits an admin route (POST /api/events)', async () => {
    const token = await registerAndLogin();

    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(403);
  });
});
