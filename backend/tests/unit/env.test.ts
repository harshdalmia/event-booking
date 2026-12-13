import { parseEnv } from '../../src/config/env';

const REQUIRED = { DATABASE_URL: 'postgresql://localhost/db', JWT_SECRET: 'secret' };
const SMTP = { SMTP_HOST: 'smtp.gmail.com', MAIL_FROM: 'EventBooking <me@gmail.com>' };

describe('parseEnv: email settings', () => {
  it('leaves email sending off when SMTP_HOST is not set', () => {
    const env = parseEnv(REQUIRED);

    expect(env.SMTP_HOST).toBeUndefined();
    expect(env.MAIL_FROM).toBeUndefined();
  });

  it('defaults SMTP_PORT to 587', () => {
    expect(parseEnv({ ...REQUIRED, ...SMTP }).SMTP_PORT).toBe(587);
  });

  it('reads SMTP_PORT as a number', () => {
    expect(parseEnv({ ...REQUIRED, ...SMTP, SMTP_PORT: '1025' }).SMTP_PORT).toBe(1025);
  });

  it('accepts a username and password together', () => {
    const env = parseEnv({ ...REQUIRED, ...SMTP, SMTP_USER: 'me@gmail.com', SMTP_PASS: 'app-password' });

    expect(env.SMTP_USER).toBe('me@gmail.com');
    expect(env.SMTP_PASS).toBe('app-password');
  });

  it('accepts no username or password (e.g. Mailpit)', () => {
    expect(() => parseEnv({ ...REQUIRED, ...SMTP })).not.toThrow();
  });

  it('requires MAIL_FROM when SMTP_HOST is set', () => {
    expect(() => parseEnv({ ...REQUIRED, SMTP_HOST: 'smtp.gmail.com' })).toThrow(/MAIL_FROM/);
  });

  it.each([
    ['SMTP_USER without SMTP_PASS', { SMTP_USER: 'me@gmail.com' }],
    ['SMTP_PASS without SMTP_USER', { SMTP_PASS: 'app-password' }],
  ])('rejects %s', (_label, extra) => {
    expect(() => parseEnv({ ...REQUIRED, ...SMTP, ...extra })).toThrow(/SMTP_USER and SMTP_PASS/);
  });

  it.each(['0', '70000', 'abc'])('rejects SMTP_PORT=%s', (port) => {
    expect(() => parseEnv({ ...REQUIRED, ...SMTP, SMTP_PORT: port })).toThrow(/SMTP_PORT/);
  });

  it('treats empty values as not set, as in a copied .env.example', () => {
    const env = parseEnv({ ...REQUIRED, SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', MAIL_FROM: '' });

    expect(env.SMTP_HOST).toBeUndefined();
  });
});

describe('parseEnv: APP_TIMEZONE', () => {
  it('defaults to India time', () => {
    expect(parseEnv(REQUIRED).APP_TIMEZONE).toBe('Asia/Kolkata');
  });

  it('accepts any IANA time zone', () => {
    expect(parseEnv({ ...REQUIRED, APP_TIMEZONE: 'Europe/London' }).APP_TIMEZONE).toBe('Europe/London');
  });

  it('rejects an unknown time zone', () => {
    expect(() => parseEnv({ ...REQUIRED, APP_TIMEZONE: 'Mars/Olympus' })).toThrow(/APP_TIMEZONE/);
  });
});

describe('parseEnv: production safety', () => {
  const STRONG_SECRET = 'x'.repeat(32);

  it.each(['change-me', 'x'.repeat(31)])('rejects a JWT_SECRET shorter than 32 characters in production (%s)', (secret) => {
    expect(() => parseEnv({ ...REQUIRED, NODE_ENV: 'production', JWT_SECRET: secret })).toThrow(/JWT_SECRET/);
  });

  it('accepts a 32-character JWT_SECRET in production', () => {
    expect(() => parseEnv({ ...REQUIRED, NODE_ENV: 'production', JWT_SECRET: STRONG_SECRET })).not.toThrow();
  });

  it('allows a short JWT_SECRET outside production', () => {
    expect(() => parseEnv({ ...REQUIRED, NODE_ENV: 'development', JWT_SECRET: 'dev' })).not.toThrow();
  });
});

describe('parseEnv: STATIC_DIR', () => {
  it('is off by default', () => {
    expect(parseEnv(REQUIRED).STATIC_DIR).toBeUndefined();
  });

  it('is read when set, and empty counts as not set', () => {
    expect(parseEnv({ ...REQUIRED, STATIC_DIR: '../frontend/dist' }).STATIC_DIR).toBe('../frontend/dist');
    expect(parseEnv({ ...REQUIRED, STATIC_DIR: '' }).STATIC_DIR).toBeUndefined();
  });
});

describe('parseEnv: Brevo email API', () => {
  const BREVO = { BREVO_API_KEY: 'xkeysib-123', MAIL_FROM: 'EventBooking <me@gmail.com>' };

  it('accepts an API key with a sender', () => {
    expect(parseEnv({ ...REQUIRED, ...BREVO }).BREVO_API_KEY).toBe('xkeysib-123');
  });

  it('requires MAIL_FROM when BREVO_API_KEY is set', () => {
    expect(() => parseEnv({ ...REQUIRED, BREVO_API_KEY: 'xkeysib-123' })).toThrow(/MAIL_FROM/);
  });

  it('rejects SMTP and Brevo set together, so it is clear which one sends', () => {
    expect(() => parseEnv({ ...REQUIRED, ...BREVO, SMTP_HOST: 'smtp.gmail.com' })).toThrow(/either SMTP_HOST or BREVO_API_KEY/);
  });
});

describe('parseEnv: MAIL_FROM format', () => {
  it.each(['me@gmail.com', 'EventBooking <me@gmail.com>', '"Event Booking" <me@gmail.com>'])('accepts %s', (from) => {
    expect(() => parseEnv({ ...REQUIRED, ...SMTP, MAIL_FROM: from })).not.toThrow();
  });

  it.each(['EventBooking', 'EventBooking <not-an-email>', 'me@'])('rejects %s', (from) => {
    expect(() => parseEnv({ ...REQUIRED, ...SMTP, MAIL_FROM: from })).toThrow(/MAIL_FROM/);
  });
});
