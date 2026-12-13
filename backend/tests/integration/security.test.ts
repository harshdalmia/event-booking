import request from 'supertest';
import { app } from '../../src/app';
import { prisma, resetDb } from '../helpers/db';
import { createUser, PASSWORD } from '../helpers/auth';

// Default login limit: 5 failed attempts per IP + email per 15 minutes.
const MAX_FAILED_LOGINS = 5;

function login(email: string, password: string) {
  return request(app).post('/api/auth/login').send({ email, password });
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('security headers', () => {
  it('sets helmet headers and hides x-powered-by', async () => {
    const res = await request(app).get('/api/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('lets pages load event images from any https host, but nothing insecure', async () => {
    const res = await request(app).get('/api/health');

    const imgSrc = res.headers['content-security-policy']
      .split(';')
      .map((d: string) => d.trim())
      .find((d: string) => d.startsWith('img-src'));
    expect(imgSrc?.split(/\s+/).sort()).toEqual(['https:', 'data:', "'self'", 'img-src'].sort());
  });
});

describe('login rate limiting', () => {
  it('blocks an account after too many failed attempts, even with the right password', async () => {
    const user = await createUser();
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) {
      expect((await login(user.email, 'WrongPassword1!')).status).toBe(401);
    }

    const blocked = await login(user.email, 'WrongPassword1!');
    const blockedCorrect = await login(user.email, PASSWORD);

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toEqual(expect.any(String));
    expect(blockedCorrect.status).toBe(429);
  });

  it('does not count successful logins', async () => {
    const user = await createUser();

    for (let i = 0; i < MAX_FAILED_LOGINS + 2; i++) {
      expect((await login(user.email, PASSWORD)).status).toBe(200);
    }
  });

  it('limits per email, so other accounts can still log in', async () => {
    const locked = await createUser();
    const other = await createUser();
    for (let i = 0; i <= MAX_FAILED_LOGINS; i++) await login(locked.email, 'WrongPassword1!');

    const res = await login(other.email, PASSWORD);

    expect(res.status).toBe(200);
  });
});
