import { createTransport } from 'nodemailer';
import { env, type Env } from '../config/env';

export interface SmtpConfig {
  host: string;
  port: number;
  /** Both or neither: servers like Mailpit take no login. */
  user?: string;
  pass?: string;
  from: string;
}

export interface MailConfig {
  nodeEnv: Env['NODE_ENV'];
  resetTtlMinutes: number;
  /** Not set: no email is sent (development prints the link instead). */
  smtp?: SmtpConfig;
}

export interface SmtpOptions {
  host: string;
  port: number;
  /** true: TLS from the start (port 465). false: upgrade with STARTTLS (587, 25, 1025). */
  secure: boolean;
  auth?: { user: string; pass: string };
}

interface MailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Transport {
  sendMail(message: MailMessage): Promise<unknown>;
}

export type CreateTransport = (options: SmtpOptions) => Transport;

export interface Mailer {
  sendPasswordReset(to: string, resetUrl: string): Promise<void>;
}

type MailEnv = Pick<Env, 'NODE_ENV' | 'PASSWORD_RESET_TTL_MINUTES'> &
  Partial<Pick<Env, 'SMTP_HOST' | 'SMTP_PORT' | 'SMTP_USER' | 'SMTP_PASS' | 'MAIL_FROM'>>;

export function mailConfigFromEnv(source: MailEnv): MailConfig {
  const smtp =
    source.SMTP_HOST && source.MAIL_FROM
      ? {
          host: source.SMTP_HOST,
          port: source.SMTP_PORT ?? 587,
          user: source.SMTP_USER,
          pass: source.SMTP_PASS,
          from: source.MAIL_FROM,
        }
      : undefined;

  return { nodeEnv: source.NODE_ENV, resetTtlMinutes: source.PASSWORD_RESET_TTL_MINUTES, smtp };
}

const nodemailerTransport: CreateTransport = (options) => createTransport(options);

/**
 * Outgoing email. With SMTP configured it sends real email through any provider
 * (Gmail, Resend, Brevo...) or a local catcher like Mailpit. Without it, development
 * prints the reset link to the console so the flow can still be tried.
 *
 * Delivery errors are passed to the caller, which decides what the user sees.
 */
export function createMailer(config: MailConfig, makeTransport: CreateTransport = nodemailerTransport): Mailer {
  const { smtp } = config;
  // Created once: nodemailer opens connections only when sending.
  const transport = smtp ? makeTransport(smtpOptions(smtp)) : undefined;

  return {
    async sendPasswordReset(to, resetUrl) {
      if (smtp && transport) {
        await transport.sendMail({
          from: smtp.from,
          to,
          ...passwordResetEmail(resetUrl, config.resetTtlMinutes),
        });
        return;
      }

      if (config.nodeEnv === 'development') {
        console.log(`[mailer] Password reset link for ${to}:\n  ${resetUrl}`);
      } else if (config.nodeEnv === 'production') {
        // Never log the link itself in production: anyone reading the logs could use it.
        console.warn(`[mailer] No email provider configured; password reset email for ${to} was not sent.`);
      }
    },
  };
}

function smtpOptions(smtp: SmtpConfig): SmtpOptions {
  const options: SmtpOptions = { host: smtp.host, port: smtp.port, secure: smtp.port === 465 };
  if (smtp.user && smtp.pass) options.auth = { user: smtp.user, pass: smtp.pass };
  return options;
}

function passwordResetEmail(resetUrl: string, ttlMinutes: number) {
  const expiry = `This link expires in ${ttlMinutes} minutes and can only be used once.`;
  const ignore = "If you didn't ask to reset your password, you can ignore this email.";
  const url = escapeHtml(resetUrl);

  return {
    subject: 'Reset your EventBooking password',
    text: ['Someone asked to reset the password for your EventBooking account.', '',
      `Reset it here: ${resetUrl}`, '', expiry, ignore].join('\n'),
    html: `<p>Someone asked to reset the password for your EventBooking account.</p>
<p><a href="${url}">Reset your password</a></p>
<p>Or paste this link into your browser:<br>${url}</p>
<p>${expiry}</p>
<p>${escapeHtml(ignore)}</p>`,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The app's mailer. Kept as an object so tests can spy on it: jest.spyOn(mailer, 'sendPasswordReset'). */
export const mailer: Mailer = createMailer(mailConfigFromEnv(env));
