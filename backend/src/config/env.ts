import 'dotenv/config';
import { z } from 'zod';
import { parseMailbox } from '../common/mailbox';

const MIN_PRODUCTION_SECRET_LENGTH = 32;

const envSchema = z.object({
  TRUST_PROXY: z.coerce.number().int().nonnegative().default(0),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  /** Folder with the frontend build, served by the API in production (e.g. ../frontend/dist). */
  STATIC_DIR: optionalString(),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  JWT_EXPIRES_IN: z.string().default('1d'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  /** Frontend URL, used to build links in emails. */
  APP_URL: z.url().default('http://localhost:5173'),
  /** IANA time zone for dates written into emails. */
  APP_TIMEZONE: z.preprocess(
    emptyAsUnset,
    z.string().refine(isTimeZone, 'Unknown time zone').default('Asia/Kolkata'),
  ),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),

  /** Outgoing email over SMTP. Leave SMTP_HOST empty to turn sending off. */
  SMTP_HOST: optionalString(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  /** Leave both empty for servers without login, such as Mailpit. */
  SMTP_USER: optionalString(),
  SMTP_PASS: optionalString(),
  /** Email over HTTPS instead of SMTP, for hosts that block SMTP (e.g. Render's free tier). */
  BREVO_API_KEY: optionalString(),
  /** Sender shown in emails, e.g. "EventBooking <you@gmail.com>". */
  MAIL_FROM: optionalString(),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' && env.JWT_SECRET.length < MIN_PRODUCTION_SECRET_LENGTH) {
    ctx.addIssue({
      code: 'custom',
      path: ['JWT_SECRET'],
      message: `JWT_SECRET must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production`,
    });
  }
  if (env.SMTP_HOST && env.BREVO_API_KEY) {
    ctx.addIssue({
      code: 'custom',
      path: ['BREVO_API_KEY'],
      message: 'Set either SMTP_HOST or BREVO_API_KEY, not both',
    });
  }
  if ((env.SMTP_HOST || env.BREVO_API_KEY) && !env.MAIL_FROM) {
    ctx.addIssue({
      code: 'custom',
      path: ['MAIL_FROM'],
      message: 'MAIL_FROM is required when SMTP_HOST or BREVO_API_KEY is set',
    });
  }
  if (env.MAIL_FROM && !parseMailbox(env.MAIL_FROM)) {
    ctx.addIssue({
      code: 'custom',
      path: ['MAIL_FROM'],
      message: 'MAIL_FROM must be an email address, optionally with a name: Name <you@example.com>',
    });
  }
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASS)) {
    ctx.addIssue({ code: 'custom', path: ['SMTP_USER'], message: 'Set SMTP_USER and SMTP_PASS together, or neither' });
  }
});

/** An empty value (as in a copied .env.example) counts as not set. */
function emptyAsUnset(value: unknown): unknown {
  return value === '' ? undefined : value;
}

function optionalString() {
  return z.preprocess(emptyAsUnset, z.string().optional());
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  return envSchema.parse(source);
}

export const env = parseEnv(process.env);
