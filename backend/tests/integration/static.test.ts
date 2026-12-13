import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/app';

// A stand-in for frontend/dist: index.html plus one hashed asset, as `vite build` makes.
let staticDir: string;
const INDEX_HTML = '<!doctype html><html><body><div id="root">EventBooking app shell</div></body></html>';
const ASSET_JS = 'console.log("app");';

beforeAll(() => {
  staticDir = mkdtempSync(join(tmpdir(), 'eventbooking-static-'));
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), INDEX_HTML);
  writeFileSync(join(staticDir, 'assets', 'index-abc123.js'), ASSET_JS);
});

afterAll(() => {
  rmSync(staticDir, { recursive: true, force: true });
});

describe('serving the frontend build (STATIC_DIR set)', () => {
  const app = () => createApp({ staticDir });

  it('serves index.html at /', async () => {
    const res = await request(app()).get('/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('EventBooking app shell');
  });

  it.each(['/events/123', '/bookings', '/admin/bookings', '/reset-password?token=abc'])(
    'serves index.html for the client-side route %s',
    async (path) => {
      const res = await request(app()).get(path);

      expect(res.status).toBe(200);
      expect(res.text).toContain('EventBooking app shell');
    },
  );

  it('never caches index.html, so a new deploy is picked up at once', async () => {
    const res = await request(app()).get('/bookings');

    expect(res.headers['cache-control']).toMatch(/no-cache/);
  });

  it('serves built assets, cached for a long time (their names change with each build)', async () => {
    const res = await request(app()).get('/assets/index-abc123.js');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toBe(ASSET_JS);
    expect(res.headers['cache-control']).toMatch(/max-age=31536000/);
    expect(res.headers['cache-control']).toMatch(/immutable/);
  });

  it('returns 404 for a missing asset instead of the app shell', async () => {
    const res = await request(app()).get('/assets/missing.js');

    expect(res.status).toBe(404);
    expect(res.text).not.toContain('EventBooking app shell');
  });

  it('keeps JSON 404s for unknown API routes', async () => {
    const res = await request(app()).get('/api/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Route not found' });
  });

  it('still serves the API', async () => {
    const res = await request(app()).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('only falls back to the app shell for GET requests', async () => {
    const res = await request(app()).post('/bookings');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Route not found' });
  });

  it('sends the security headers with the page too', async () => {
    const res = await request(app()).get('/');

    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('without STATIC_DIR (API only, as in development)', () => {
  it('returns a JSON 404 at /', async () => {
    const res = await request(createApp()).get('/');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Route not found' });
  });
});
