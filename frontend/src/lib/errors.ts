import { ApiError } from '../api/client';

/** The server's message for API errors, a generic one for anything else. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}
