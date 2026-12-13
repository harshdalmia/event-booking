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
