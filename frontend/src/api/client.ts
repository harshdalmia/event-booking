const API_URL = import.meta.env.VITE_API_URL ?? '/api';

export const TOKEN_KEY = 'eventbooking.token';

const GENERIC_ERROR = 'Something went wrong. Please try again.';
const NETWORK_ERROR = 'Could not reach the server. Check your connection.';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();

/**
 * Called when a request that carried a token gets 401: the session has expired or been revoked.
 * The token has already been cleared by then. Returns a function that unsubscribes.
 */
export function onUnauthorized(listener: Listener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

/** Every failed request becomes one of these. status 0 means the server was never reached. */
export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

/** fetch wrapper: JSON in and out, adds the saved token, and throws ApiError on failure. */
export async function apiFetch<T>(path: string, { method = 'GET', body, signal }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, NETWORK_ERROR);
  }

  if (response.status === 204) return undefined as T;

  const data: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    // Only a 401 on a request that sent a token means the session is gone.
    // A 401 without one (e.g. a wrong password at login) is just a normal error.
    if (response.status === 401 && token) {
      clearToken();
      unauthorizedListeners.forEach((listener) => listener());
    }
    const { message, details } = (data ?? {}) as { message?: unknown; details?: unknown };
    throw new ApiError(response.status, typeof message === 'string' ? message : GENERIC_ERROR, details);
  }

  return data as T;
}
