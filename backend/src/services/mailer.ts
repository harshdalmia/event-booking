import { createTransport } from 'nodemailer';
import { env, type Env } from '../config/env';
import { parseMailbox } from '../common/mailbox';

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
  /** IANA time zone for dates in emails, e.g. Asia/Kolkata. */
  timeZone: string;
  /** Neither set: no email is sent (development prints a summary instead). */
  smtp?: SmtpConfig;
  /** Brevo's HTTPS API: for hosts that block SMTP, such as Render's free tier. */
  brevo?: BrevoConfig;
}

export interface BrevoConfig {
  apiKey: string;
  from: string;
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

export interface BookingConfirmation {
  /** The user's name, for the greeting. */
  name: string;
  bookingId: string;
  eventName: string;
  venue: string;
  startsAt: Date;
  tickets: number;
  /** The ticket tier, e.g. "VIP" or "General". */
  tierName: string;
  /** Rupees. */
  totalPrice: number;
  /** Where the user can see or cancel their bookings. */
  manageUrl: string;
}

export interface Mailer {
  sendPasswordReset(to: string, resetUrl: string): Promise<void>;
  sendBookingConfirmation(to: string, booking: BookingConfirmation): Promise<void>;
}

type MailEnv = Pick<Env, 'NODE_ENV' | 'PASSWORD_RESET_TTL_MINUTES'> &
  Partial<
    Pick<Env, 'APP_TIMEZONE' | 'SMTP_HOST' | 'SMTP_PORT' | 'SMTP_USER' | 'SMTP_PASS' | 'BREVO_API_KEY' | 'MAIL_FROM'>
  >;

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
  const brevo =
    source.BREVO_API_KEY && source.MAIL_FROM ? { apiKey: source.BREVO_API_KEY, from: source.MAIL_FROM } : undefined;

  return {
    nodeEnv: source.NODE_ENV,
    resetTtlMinutes: source.PASSWORD_RESET_TTL_MINUTES,
    timeZone: source.APP_TIMEZONE ?? 'Asia/Kolkata',
    smtp,
    brevo,
  };
}

const nodemailerTransport: CreateTransport = (options) => createTransport(options);

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Sends through Brevo's transactional email API over HTTPS (port 443), which hosts don't block. */
export function brevoTransport(apiKey: string, fetchFn: Fetch = (url, init) => fetch(url, init)): Transport {
  return {
    async sendMail(message) {
      const sender = parseMailbox(message.from);
      if (!sender) throw new Error(`Invalid sender address: ${message.from}`);

      const res = await fetchFn(BREVO_URL, {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender,
          to: [{ email: message.to }],
          subject: message.subject,
          textContent: message.text,
          htmlContent: message.html,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(`Brevo rejected the email (${res.status}): ${body.message ?? res.statusText}`);
      }
    },
  };
}

interface Email {
  subject: string;
  text: string;
  html: string;
}

/**
 * Outgoing email. With SMTP configured it sends real email through any provider
 * (Gmail, Resend, Brevo...) or a local catcher like Mailpit. With BREVO_API_KEY it sends
 * over HTTPS instead, for hosts that block SMTP. Without it, development
 * prints a summary to the console so the flows can still be tried.
 *
 * Delivery errors are passed to the caller, which decides what the user sees.
 */
export function createMailer(config: MailConfig, makeTransport: CreateTransport = nodemailerTransport): Mailer {
  const sender = config.brevo ?? config.smtp;
  // Created once: nodemailer opens connections only when sending.
  const transport = config.brevo
    ? brevoTransport(config.brevo.apiKey)
    : config.smtp
      ? makeTransport(smtpOptions(config.smtp))
      : undefined;

  /**
   * devSummary is printed in development when there is no SMTP. It may contain secrets
   * (the reset link), so it is never printed in production.
   */
  async function deliver(to: string, email: Email, devSummary: string): Promise<void> {
    if (sender && transport) {
      await transport.sendMail({ from: sender.from, to, ...email });
      return;
    }

    if (config.nodeEnv === 'development') {
      console.log(`[mailer] ${devSummary}`);
    } else if (config.nodeEnv === 'production') {
      console.warn(`[mailer] No email provider configured; "${email.subject}" email for ${to} was not sent.`);
    }
  }

  return {
    sendPasswordReset(to, resetUrl) {
      return deliver(
        to,
        passwordResetEmail(resetUrl, config.resetTtlMinutes),
        `Password reset link for ${to}:\n  ${resetUrl}`,
      );
    },

    sendBookingConfirmation(to, booking) {
      return deliver(
        to,
        bookingConfirmationEmail(booking, config.timeZone),
        `Booking confirmation for ${to}: ${booking.eventName}, ${ticketCount(booking.tickets)}`,
      );
    },
  };
}

function smtpOptions(smtp: SmtpConfig): SmtpOptions {
  const options: SmtpOptions = { host: smtp.host, port: smtp.port, secure: smtp.port === 465 };
  if (smtp.user && smtp.pass) options.auth = { user: smtp.user, pass: smtp.pass };
  return options;
}

function passwordResetEmail(resetUrl: string, ttlMinutes: number): Email {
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

function bookingConfirmationEmail(booking: BookingConfirmation, timeZone: string): Email {
  const when = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeStyle: 'short', timeZone }).format(
    booking.startsAt,
  );
  const total = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(booking.totalPrice);
  const rows: [string, string][] = [
    ['Event', booking.eventName],
    ['Venue', booking.venue],
    ['When', when],
    ['Tickets', `${ticketCount(booking.tickets)} · ${booking.tierName}`],
    ['Total', total],
    ['Booking ID', booking.bookingId],
  ];
  const url = escapeHtml(booking.manageUrl);

  return {
    subject: `Booking confirmed: ${booking.eventName}`,
    text: [
      `Hi ${booking.name},`, '',
      'Your booking is confirmed.', '',
      ...rows.map(([label, value]) => `${label}: ${value}`), '',
      `See or cancel your bookings: ${booking.manageUrl}`,
    ].join('\n'),
    html: `<p>Hi ${escapeHtml(booking.name)},</p>
<p>Your booking is confirmed.</p>
<table cellpadding="4">
${rows.map(([label, value]) => `<tr><th align="left">${label}</th><td>${escapeHtml(value)}</td></tr>`).join('\n')}
</table>
<p><a href="${url}">See or cancel your bookings</a></p>`,
  };
}

function ticketCount(tickets: number): string {
  return `${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}`;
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
