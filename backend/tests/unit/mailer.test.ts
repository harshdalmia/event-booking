import { createMailer, mailConfigFromEnv, type BookingConfirmation, type MailConfig } from '../../src/services/mailer';

const TO = 'user@example.com';
const RESET_URL = 'http://localhost:5173/reset-password?token=' + 'a'.repeat(64);

const SMTP = {
  host: 'smtp.example.com',
  port: 587,
  user: 'mailer-user',
  pass: 'mailer-pass',
  from: 'EventBooking <no-reply@example.com>',
};

function setup(config: Partial<MailConfig> = {}) {
  const sendMail = jest.fn().mockResolvedValue({ messageId: 'id-1' });
  const createTransport = jest.fn().mockReturnValue({ sendMail });
  const mailer = createMailer(
    { nodeEnv: 'production', resetTtlMinutes: 30, timeZone: 'Asia/Kolkata', smtp: SMTP, ...config },
    createTransport,
  );
  return { mailer, sendMail, createTransport };
}

let log: jest.SpyInstance;
let warn: jest.SpyInstance;

beforeEach(() => {
  log = jest.spyOn(console, 'log').mockImplementation(() => {});
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  log.mockRestore();
  warn.mockRestore();
});

/** Everything written to the console during the test, as one string. */
function consoleOutput(): string {
  return [...log.mock.calls, ...warn.mock.calls].flat().map(String).join('\n');
}

describe('createMailer with SMTP configured', () => {
  it('creates an SMTP transport from the config, with STARTTLS on port 587', () => {
    const { createTransport } = setup();

    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      auth: { user: 'mailer-user', pass: 'mailer-pass' },
    });
  });

  it('uses an implicit TLS connection on port 465', () => {
    const { createTransport } = setup({ smtp: { ...SMTP, port: 465 } });

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 465, secure: true }));
  });

  it('leaves out auth when no username is set (e.g. Mailpit)', () => {
    const { createTransport } = setup({
      smtp: { host: 'localhost', port: 1025, from: SMTP.from },
    });

    expect(createTransport).toHaveBeenCalledWith({ host: 'localhost', port: 1025, secure: false });
  });

  it('sends one reset email to the user, from the configured sender', async () => {
    const { mailer, sendMail } = setup();

    await mailer.sendPasswordReset(TO, RESET_URL);

    expect(sendMail).toHaveBeenCalledTimes(1);
    const message = sendMail.mock.calls[0][0];
    expect(message.to).toBe(TO);
    expect(message.from).toBe(SMTP.from);
    expect(message.subject).toBe('Reset your EventBooking password');
  });

  it('puts the link and its expiry in both the plain text and the HTML', async () => {
    const { mailer, sendMail } = setup({ resetTtlMinutes: 45 });

    await mailer.sendPasswordReset(TO, RESET_URL);

    const { text, html } = sendMail.mock.calls[0][0];
    expect(text).toContain(RESET_URL);
    expect(text).toContain('45 minutes');
    expect(html).toContain(`href="${RESET_URL}"`);
    expect(html).toContain('45 minutes');
  });

  it('reuses one transport for every email', async () => {
    const { mailer, sendMail, createTransport } = setup();

    await mailer.sendPasswordReset(TO, RESET_URL);
    await mailer.sendPasswordReset('other@example.com', RESET_URL);

    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it('passes delivery errors on to the caller', async () => {
    const { mailer, sendMail } = setup();
    sendMail.mockRejectedValue(new Error('SMTP down'));

    await expect(mailer.sendPasswordReset(TO, RESET_URL)).rejects.toThrow('SMTP down');
  });

  it.each(['development', 'production'] as const)('never logs the link (%s)', async (nodeEnv) => {
    const { mailer } = setup({ nodeEnv });

    await mailer.sendPasswordReset(TO, RESET_URL);

    expect(consoleOutput()).not.toContain(RESET_URL);
  });
});

describe('createMailer without SMTP', () => {
  it('never creates a transport', async () => {
    const { mailer, createTransport } = setup({ smtp: undefined, nodeEnv: 'development' });

    await mailer.sendPasswordReset(TO, RESET_URL);

    expect(createTransport).not.toHaveBeenCalled();
  });

  it('prints the link in development, so the flow can be tried without email', async () => {
    const { mailer } = setup({ smtp: undefined, nodeEnv: 'development' });

    await mailer.sendPasswordReset(TO, RESET_URL);

    expect(consoleOutput()).toContain(RESET_URL);
  });

  it('warns in production without printing the link', async () => {
    const { mailer } = setup({ smtp: undefined, nodeEnv: 'production' });

    await mailer.sendPasswordReset(TO, RESET_URL);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(consoleOutput()).toContain(TO);
    expect(consoleOutput()).not.toContain(RESET_URL);
  });

  it('stays silent in tests', async () => {
    const { mailer } = setup({ smtp: undefined, nodeEnv: 'test' });

    await mailer.sendPasswordReset(TO, RESET_URL);

    expect(consoleOutput()).toBe('');
  });
});

describe('mailConfigFromEnv', () => {
  const base = { NODE_ENV: 'production', PASSWORD_RESET_TTL_MINUTES: 30, APP_TIMEZONE: 'Asia/Kolkata' } as const;

  it('has no SMTP settings when SMTP_HOST is not set', () => {
    expect(mailConfigFromEnv(base)).toEqual({
      nodeEnv: 'production',
      resetTtlMinutes: 30,
      timeZone: 'Asia/Kolkata',
      smtp: undefined,
    });
  });

  it('passes on the time zone used for dates in emails', () => {
    expect(mailConfigFromEnv({ ...base, APP_TIMEZONE: 'Europe/London' }).timeZone).toBe('Europe/London');
  });

  it('builds the SMTP settings when SMTP_HOST is set', () => {
    const config = mailConfigFromEnv({
      ...base,
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: 587,
      SMTP_USER: 'me@gmail.com',
      SMTP_PASS: 'app-password',
      MAIL_FROM: 'EventBooking <me@gmail.com>',
    });

    expect(config.smtp).toEqual({
      host: 'smtp.gmail.com',
      port: 587,
      user: 'me@gmail.com',
      pass: 'app-password',
      from: 'EventBooking <me@gmail.com>',
    });
  });
});

describe('sendBookingConfirmation', () => {
  const BOOKING: BookingConfirmation = {
    name: 'Asha',
    bookingId: 'b0b1c2d3-0000-4000-8000-000000000001',
    eventName: 'Jazz Evening',
    venue: 'Blue Room',
    // 8:00 pm in India, 2:30 pm UTC
    startsAt: new Date('2027-01-15T14:30:00Z'),
    tickets: 3,
    totalPrice: 1500,
    manageUrl: 'http://localhost:5173/bookings',
  };

  it('sends one email to the user, from the configured sender', async () => {
    const { mailer, sendMail } = setup();

    await mailer.sendBookingConfirmation(TO, BOOKING);

    expect(sendMail).toHaveBeenCalledTimes(1);
    const message = sendMail.mock.calls[0][0];
    expect(message.to).toBe(TO);
    expect(message.from).toBe(SMTP.from);
    expect(message.subject).toBe('Booking confirmed: Jazz Evening');
  });

  it('includes the booking details in both the plain text and the HTML', async () => {
    const { mailer, sendMail } = setup();

    await mailer.sendBookingConfirmation(TO, BOOKING);

    const { text, html } = sendMail.mock.calls[0][0];
    for (const body of [text, html]) {
      expect(body).toContain('Asha');
      expect(body).toContain('Jazz Evening');
      expect(body).toContain('Blue Room');
      expect(body).toContain('Friday, 15 January 2027 at 8:00 pm');
      expect(body).toContain('3 tickets');
      expect(body).toContain('₹1,500.00');
      expect(body).toContain(BOOKING.bookingId);
    }
    expect(text).toContain(BOOKING.manageUrl);
    expect(html).toContain(`href="${BOOKING.manageUrl}"`);
  });

  it('writes the time in the configured time zone', async () => {
    const { mailer, sendMail } = setup({ timeZone: 'UTC' });

    await mailer.sendBookingConfirmation(TO, BOOKING);

    expect(sendMail.mock.calls[0][0].text).toContain('Friday, 15 January 2027 at 2:30 pm');
  });

  it('says "1 ticket" for a single ticket', async () => {
    const { mailer, sendMail } = setup();

    await mailer.sendBookingConfirmation(TO, { ...BOOKING, tickets: 1 });

    expect(sendMail.mock.calls[0][0].text).toContain('1 ticket');
    expect(sendMail.mock.calls[0][0].text).not.toContain('1 tickets');
  });

  it('escapes HTML in names typed by people', async () => {
    const { mailer, sendMail } = setup();

    await mailer.sendBookingConfirmation(TO, { ...BOOKING, name: '<b>Asha</b>', eventName: 'Rock & <script>x</script>' });

    const { html } = sendMail.mock.calls[0][0];
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>Asha</b>');
    expect(html).toContain('Rock &amp; &lt;script&gt;');
  });

  it('passes delivery errors on to the caller', async () => {
    const { mailer, sendMail } = setup();
    sendMail.mockRejectedValue(new Error('SMTP down'));

    await expect(mailer.sendBookingConfirmation(TO, BOOKING)).rejects.toThrow('SMTP down');
  });

  describe('without SMTP', () => {
    it('prints a one-line summary in development', async () => {
      const { mailer, createTransport } = setup({ smtp: undefined, nodeEnv: 'development' });

      await mailer.sendBookingConfirmation(TO, BOOKING);

      expect(createTransport).not.toHaveBeenCalled();
      expect(consoleOutput()).toContain(TO);
      expect(consoleOutput()).toContain('Jazz Evening');
    });

    it('warns in production', async () => {
      const { mailer } = setup({ smtp: undefined, nodeEnv: 'production' });

      await mailer.sendBookingConfirmation(TO, BOOKING);

      expect(warn).toHaveBeenCalledTimes(1);
      expect(consoleOutput()).toContain(TO);
    });

    it('stays silent in tests', async () => {
      const { mailer } = setup({ smtp: undefined, nodeEnv: 'test' });

      await mailer.sendBookingConfirmation(TO, BOOKING);

      expect(consoleOutput()).toBe('');
    });
  });
});
