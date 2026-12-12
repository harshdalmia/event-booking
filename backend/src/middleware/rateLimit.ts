import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env';

/** Key = client IP + email from the body, so one targeted account doesn't block others. */
function ipAndEmailKey(req: Request): string {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return `${ipKeyGenerator(req.ip ?? '')}:${email}`;
}

/**
 * Brute-force protection for login: counts failed attempts per IP + email.
 * Successful logins are not counted.
 * Behind a reverse proxy, set Express's `trust proxy` so req.ip is the client's address.
 */
export const loginRateLimit = rateLimit({
  windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
  limit: env.LOGIN_RATE_LIMIT_MAX,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: ipAndEmailKey,
  message: { message: 'Too many failed login attempts. Please try again later.' },
});

/** Stops anyone flooding a user's inbox with reset emails. Every request counts. */
export const forgotPasswordRateLimit = rateLimit({
  windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: ipAndEmailKey,
  message: { message: 'Too many password reset requests. Please try again later.' },
});
