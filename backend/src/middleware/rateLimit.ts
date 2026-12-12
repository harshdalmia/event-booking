import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env';

/**
 * Brute-force protection for login: counts failed attempts per IP + email.
 * Successful logins are not counted, and one locked account doesn't block others.
 * Behind a reverse proxy, set Express's `trust proxy` so req.ip is the client's address.
 */
export const loginRateLimit = rateLimit({
  windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
  limit: env.LOGIN_RATE_LIMIT_MAX,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `${ipKeyGenerator(req.ip ?? '')}:${email}`;
  },
  message: { message: 'Too many failed login attempts. Please try again later.' },
});
