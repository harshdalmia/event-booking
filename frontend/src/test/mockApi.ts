import { vi } from 'vitest';

export interface MockRequest {
  method: string;
  path: string;
  body: unknown;
  headers: Headers;
}

export interface MockResponse {
  status: number;
  body?: unknown;
}

type Route = MockResponse | ((req: MockRequest) => MockResponse | Promise<MockResponse>);

/**
 * Replaces global fetch with a fake API. Routes are keyed "METHOD /path", e.g. "POST /api/auth/login".
 * Every request is recorded in `calls`. Unknown routes answer 500 so tests fail loudly.
 */
export function mockApi(routes: Record<string, Route>) {
  const calls: MockRequest[] = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.toString(), 'http://localhost');
    const method = (init.method ?? 'GET').toUpperCase();
    const request: MockRequest = {
      method,
      path: url.pathname + url.search,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      headers: new Headers(init.headers),
    };
    calls.push(request);

    const route = routes[`${method} ${url.pathname}`];
    const { status, body } = !route
      ? { status: 500, body: { message: `No mock for ${method} ${url.pathname}` } }
      : typeof route === 'function'
        ? await route(request)
        : route;

    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

/** A response that never arrives, for testing loading states. */
export function pending(): Promise<MockResponse> {
  return new Promise(() => {});
}
