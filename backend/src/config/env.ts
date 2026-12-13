import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  TRUST_PROXY: z.coerce.number().int().nonnegative().default(0),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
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
  /** Sender shown in emails, e.g. "EventBooking <you@gmail.com>". */
  MAIL_FROM: optionalString(),
}).superRefine((env, ctx) => {
  if (env.SMTP_HOST && !env.MAIL_FROM) {
    ctx.addIssue({ code: 'custom', path: ['MAIL_FROM'], message: 'MAIL_FROM is required when SMTP_HOST is set' });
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
