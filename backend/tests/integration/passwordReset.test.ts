import request from 'supertest';
import { app } from '../../src/app';
import { mailer } from '../../src/services/mailer';
import { prisma, resetDb } from '../helpers/db';
import { createUser, PASSWORD } from '../helpers/auth';

const GENERIC_MESSAGE = "If an account exists for that email, we've sent a password reset link.";
const NEW_PASSWORD = 'BrandNewPass456!';

let sendSpy: jest.SpiedFunction<typeof mailer.sendPasswordReset>;

function forgot(email: unknown) {
  return request(app).post('/api/auth/forgot-password').send({ email });
}

function reset(token: unknown, password: unknown) {
  return request(app).post('/api/auth/reset-password').send({ token, password });
}

function login(email: string, password: string) {
  return request(app).post('/api/auth/login').send({ email, password });
}

/** The raw token from the link in the most recent reset email. */
function lastEmailedToken(): string {
  const [, resetUrl] = sendSpy.mock.calls.at(-1)!;
  return new URL(resetUrl).searchParams.get('token')!;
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

describe('POST /api/auth/forgot-password', () => {
  it('emails a reset link to an existing user and returns a generic message', async () => {
    const user = await createUser();

    const res = await forgot(user.email);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(GENERIC_MESSAGE);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    const [to, resetUrl] = sendSpy.mock.calls[0];
    expect(to).toBe(user.email);
    expect(resetUrl).toMatch(/^http:\/\/localhost:5173\/reset-password\?token=[a-f0-9]{64}$/);
  });

  it('stores only a hash of the token, never the token itself', async () => {
    const user = await createUser();
    await forgot(user.email);

    const rows = await prisma.passwordResetToken.findMany({ where: { userId: user.id } });

    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(lastEmailedToken());
    expect(rows[0].expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('returns the same response for an unknown email, without sending anything', async () => {
    const res = await forgot('nobody@example.com');

    expect(res.status).toBe(200);
    expect(res.body.message).toBe(GENERIC_MESSAGE);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['an invalid email', 'not-an-email'],
    ['a missing email', undefined],
  ])('returns 400 for %s', async (_label, email) => {
    const res = await forgot(email);

    expect(res.status).toBe(400);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('replaces the previous link: only the newest one works', async () => {
    const user = await createUser();
    await forgot(user.email);
    const firstToken = lastEmailedToken();
    await forgot(user.email);
    const secondToken = lastEmailedToken();

    expect((await reset(firstToken, NEW_PASSWORD)).status).toBe(400);
    expect((await reset(secondToken, NEW_PASSWORD)).status).toBe(200);
  });

  it('rate limits repeated requests for the same email (429)', async () => {
    const user = await createUser();
    for (let i = 0; i < 5; i++) expect((await forgot(user.email)).status).toBe(200);

    const res = await forgot(user.email);

    expect(res.status).toBe(429);
    expect(sendSpy).toHaveBeenCalledTimes(5);
  });

  describe('when the email cannot be sent', () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
      sendSpy.mockRejectedValue(new Error('SMTP connection refused'));
      errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      errorSpy.mockRestore();
    });

    it('still returns the generic 200, so the response does not reveal the account exists', async () => {
      const user = await createUser();

      const res = await forgot(user.email);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe(GENERIC_MESSAGE);
    });

    it('logs the failure without the reset link', async () => {
      const user = await createUser();

      await forgot(user.email);

      expect(errorSpy).toHaveBeenCalled();
      const logged = errorSpy.mock.calls.flat().map(String).join('\n');
      expect(logged).not.toContain(lastEmailedToken());
    });
  });
});

describe('POST /api/auth/reset-password', () => {
  it('sets the new password: the new one works and the old one no longer does', async () => {
    const user = await createUser();
    await forgot(user.email);

    const res = await reset(lastEmailedToken(), NEW_PASSWORD);

    expect(res.status).toBe(200);
    expect(res.body.message).toEqual(expect.any(String));
    expect((await login(user.email, NEW_PASSWORD)).status).toBe(200);
    expect((await login(user.email, PASSWORD)).status).toBe(401);
  });

  it('only works once', async () => {
    const user = await createUser();
    await forgot(user.email);
    const token = lastEmailedToken();
    await reset(token, NEW_PASSWORD);

    const res = await reset(token, 'AnotherPass789!');

    expect(res.status).toBe(400);
    expect((await login(user.email, NEW_PASSWORD)).status).toBe(200);
  });

  it('rejects an expired link', async () => {
    const user = await createUser();
    await forgot(user.email);
    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const res = await reset(lastEmailedToken(), NEW_PASSWORD);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/invalid or has expired/i);
    expect((await login(user.email, PASSWORD)).status).toBe(200);
  });

  it.each([
    ['an unknown token', 'a'.repeat(64)],
    ['a malformed token', 'not-a-token'],
    ['a missing token', undefined],
  ])('returns 400 for %s', async (_label, token) => {
    const res = await reset(token, NEW_PASSWORD);

    expect(res.status).toBe(400);
  });

  it('rejects a password that breaks the rules, and the link still works afterwards', async () => {
    const user = await createUser();
    await forgot(user.email);
    const token = lastEmailedToken();

    const tooShort = await reset(token, 'short');

    expect(tooShort.status).toBe(400);
    expect((await reset(token, NEW_PASSWORD)).status).toBe(200);
  });
});
