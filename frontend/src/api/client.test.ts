import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetch, onUnauthorized, TOKEN_KEY } from './client';
import { mockApi } from '../test/mockApi';

describe('apiFetch', () => {
  it('sends JSON to /api and returns the parsed response', async () => {
    const { calls } = mockApi({ 'POST /api/things': { status: 201, body: { ok: true } } });

    const result = await apiFetch('/things', { method: 'POST', body: { name: 'x' } });

    expect(result).toEqual({ ok: true });
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/api/things', body: { name: 'x' } });
    expect(calls[0].headers.get('Content-Type')).toBe('application/json');
  });

  it('attaches the saved token as a Bearer header', async () => {
    localStorage.setItem(TOKEN_KEY, 'abc.def.ghi');
    const { calls } = mockApi({ 'GET /api/things': { status: 200, body: {} } });

    await apiFetch('/things');

    expect(calls[0].headers.get('Authorization')).toBe('Bearer abc.def.ghi');
  });

  it('sends no Authorization header when there is no token', async () => {
    const { calls } = mockApi({ 'GET /api/things': { status: 200, body: {} } });

    await apiFetch('/things');

    expect(calls[0].headers.has('Authorization')).toBe(false);
  });

  it('returns undefined for 204 No Content', async () => {
    mockApi({ 'DELETE /api/things/1': { status: 204 } });

    await expect(apiFetch('/things/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it("throws an ApiError with the status and the server's message", async () => {
    mockApi({ 'POST /api/things': { status: 409, body: { message: 'Already exists' } } });

    const error = await apiFetch('/things', { method: 'POST', body: {} }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, message: 'Already exists' });
  });

  it('uses a generic message when the error body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Bad Gateway', { status: 502 })));

    const error = await apiFetch('/things').catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 502, message: 'Something went wrong. Please try again.' });
  });

  it('turns a network failure into an ApiError with status 0', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));

    const error = await apiFetch('/things').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, message: 'Could not reach the server. Check your connection.' });
  });

  describe('expired or revoked session', () => {
    it('clears the token and notifies listeners when a request with a token gets 401', async () => {
      localStorage.setItem(TOKEN_KEY, 'expired-token');
      mockApi({ 'GET /api/things': { status: 401, body: { message: 'Invalid or expired token' } } });
      const listener = vi.fn();
      const unsubscribe = onUnauthorized(listener);

      const error = await apiFetch('/things').catch((e: unknown) => e);

      expect(error).toMatchObject({ status: 401 });
      expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
      expect(listener).toHaveBeenCalledTimes(1);
      unsubscribe();
    });

    it('does not treat a 401 without a token (e.g. a wrong password) as an expired session', async () => {
      mockApi({ 'POST /api/auth/login': { status: 401, body: { message: 'Invalid email or password' } } });
      const listener = vi.fn();
      const unsubscribe = onUnauthorized(listener);

      await apiFetch('/auth/login', { method: 'POST', body: {} }).catch(() => undefined);

      expect(listener).not.toHaveBeenCalled();
      unsubscribe();
    });

    it('stops notifying after unsubscribing', async () => {
      localStorage.setItem(TOKEN_KEY, 'expired-token');
      mockApi({ 'GET /api/things': { status: 401, body: { message: 'Invalid or expired token' } } });
      const listener = vi.fn();
      onUnauthorized(listener)();

      await apiFetch('/things').catch(() => undefined);

      expect(listener).not.toHaveBeenCalled();
    });
  });
});
