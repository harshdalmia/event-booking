import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { authenticate } from '../../src/middleware/authenticate';
import { requireAdmin } from '../../src/middleware/requireAdmin';
import { validate } from '../../src/middleware/validate';
import { errorHandler } from '../../src/middleware/errorHandler';
import { ConflictError, ForbiddenError, UnauthorizedError, ValidationError } from '../../src/errors';

const secret = process.env.JWT_SECRET!;

function fakeReq(parts: Partial<Request> = {}): Request {
  return { headers: {}, ...parts } as Request;
}

function fakeRes() {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
}

const res = {} as Response;
let next: jest.MockedFunction<NextFunction>;

beforeEach(() => {
  next = jest.fn();
});

describe('authenticate', () => {
  it('sets req.user from a valid Bearer token', () => {
    const token = jwt.sign({ role: 'ADMIN' }, secret, { subject: 'user-1', expiresIn: '1h' });
    const req = fakeReq({ headers: { authorization: `Bearer ${token}` } });

    authenticate(req, res, next);

    expect(req.user).toEqual({ id: 'user-1', role: 'ADMIN' });
    expect(next).toHaveBeenCalled();
  });

  it.each([
    ['no header', undefined],
    ['a non-Bearer scheme', 'Basic abc'],
    ['a malformed token', 'Bearer nope'],
    ['a token signed with another secret', `Bearer ${jwt.sign({ role: 'USER' }, 'other', { subject: 'u' })}`],
    ['an expired token', `Bearer ${jwt.sign({ role: 'USER', exp: Math.floor(Date.now() / 1000) - 10 }, secret, { subject: 'u' })}`],
    ['a token without a subject', `Bearer ${jwt.sign({ role: 'USER' }, secret)}`],
    ['a token without a role', `Bearer ${jwt.sign({}, secret, { subject: 'u' })}`],
  ])('throws UnauthorizedError for %s', (_label, authorization) => {
    const req = fakeReq({ headers: authorization ? { authorization } : {} });

    expect(() => authenticate(req, res, next)).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('requireAdmin', () => {
  it('calls next for an admin', () => {
    requireAdmin(fakeReq({ user: { id: 'a', role: 'ADMIN' } }), res, next);

    expect(next).toHaveBeenCalled();
  });

  it('throws ForbiddenError for a regular user', () => {
    expect(() => requireAdmin(fakeReq({ user: { id: 'u', role: 'USER' } }), res, next)).toThrow(ForbiddenError);
  });

  it('throws UnauthorizedError when authenticate did not run', () => {
    expect(() => requireAdmin(fakeReq(), res, next)).toThrow(UnauthorizedError);
  });
});

describe('validate', () => {
  const schema = z.object({ n: z.number() });

  it('replaces req.body with the parsed data and calls next', () => {
    const req = fakeReq({ body: { n: 1, extra: true } });

    validate(schema)(req, res, next);

    expect(req.body).toEqual({ n: 1 });
    expect(next).toHaveBeenCalled();
  });

  it('throws ValidationError with per-field details', () => {
    const req = fakeReq({ body: { n: 'one' } });

    try {
      validate(schema)(req, res, next);
      throw new Error('expected validate to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).details).toEqual([{ path: 'n', message: expect.any(String) }]);
    }
    expect(next).not.toHaveBeenCalled();
  });
});

describe('errorHandler', () => {
  it('uses the status and message of an AppError', () => {
    const out = fakeRes();

    errorHandler(new ConflictError('Taken'), fakeReq(), out as unknown as Response, next);

    expect(out.status).toHaveBeenCalledWith(409);
    expect(out.json).toHaveBeenCalledWith({ message: 'Taken' });
  });

  it('includes details when the error has them', () => {
    const out = fakeRes();

    errorHandler(new ValidationError('Bad', [{ path: 'x' }]), fakeReq(), out as unknown as Response, next);

    expect(out.status).toHaveBeenCalledWith(400);
    expect(out.json).toHaveBeenCalledWith({ message: 'Bad', details: [{ path: 'x' }] });
  });

  it('maps a ZodError to 400', () => {
    const out = fakeRes();
    const zodError = z.object({ a: z.string() }).safeParse({}).error;

    errorHandler(zodError, fakeReq(), out as unknown as Response, next);

    expect(out.status).toHaveBeenCalledWith(400);
  });

  it('maps a malformed JSON body to 400', () => {
    const out = fakeRes();

    errorHandler({ type: 'entity.parse.failed' }, fakeReq(), out as unknown as Response, next);

    expect(out.status).toHaveBeenCalledWith(400);
  });

  it('hides the details of unexpected errors behind a 500', () => {
    const out = fakeRes();

    errorHandler(new Error('db password is hunter2'), fakeReq(), out as unknown as Response, next);

    expect(out.status).toHaveBeenCalledWith(500);
    expect(out.json).toHaveBeenCalledWith({ message: 'Internal server error' });
  });
});
