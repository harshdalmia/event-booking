import { env } from '../config/env';

/**
 * Outgoing email. No email provider is configured yet, so in development the reset
 * link is printed to the console. To send real email, replace the body of
 * sendPasswordReset with a call to your provider (SMTP via nodemailer, Resend, SendGrid...).
 *
 * Kept as an object so tests can spy on it: jest.spyOn(mailer, 'sendPasswordReset').
 */
export const mailer = {
  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    if (env.NODE_ENV === 'development') {
      console.log(`[mailer] Password reset link for ${to}:\n  ${resetUrl}`);
      return;
    }
    if (env.NODE_ENV === 'production') {
      // Never log the link itself in production: anyone reading the logs could use it.
      console.warn(`[mailer] No email provider configured; password reset email for ${to} was not sent.`);
    }
  },
};
