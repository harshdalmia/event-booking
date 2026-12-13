import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation } from 'react-router';
import { ApiError } from '../api/client';
import { useAuth } from '../hooks/useAuth';

const loginSchema = z.object({
  email: z.email({ error: 'Enter a valid email address' }),
  password: z.string().min(1, { error: 'Password is required' }),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { user, login, sessionExpired } = useAuth();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const state = location.state as { from?: { pathname?: string }; message?: string } | null;
  // Where ProtectedRoute sent us from, so we can go back there after logging in.
  const from = state?.from?.pathname ?? '/';
  // A notice from the previous page (e.g. "Your password has been reset"), or why they were logged out.
  const notice =
    state?.message ?? (sessionExpired ? 'Your session has expired. Please log in again.' : undefined);

  // One rule covers both cases: already logged in, and just logged in successfully.
  if (user) return <Navigate to={from} replace />;

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await login(values); // sets the user, which triggers the redirect above
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    }
  });

  return (
    <main className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="mb-6 text-2xl font-semibold">Log in</h1>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {notice && !serverError && (
          <p role="status" className="rounded bg-green-50 p-3 text-sm text-green-800">
            {notice}
          </p>
        )}
        {serverError && (
          <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
            {serverError}
          </p>
        )}

        <div>
          <label htmlFor="email" className="block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
            className="mt-1 w-full rounded border px-3 py-2"
            {...register('email')}
          />
          {errors.email && (
            <p id="email-error" className="mt-1 text-sm text-red-600">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className="block text-sm font-medium">
              Password
            </label>
            <Link to="/forgot-password" className="text-sm text-indigo-600 underline">
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
            className="mt-1 w-full rounded border px-3 py-2"
            {...register('password')}
          />
          {errors.password && (
            <p id="password-error" className="mt-1 text-sm text-red-600">
              {errors.password.message}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded bg-indigo-600 py-2 font-medium text-white disabled:opacity-60"
        >
          {isSubmitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>

      <p className="mt-4 text-sm">
        No account yet?{' '}
        <Link to="/register" className="text-indigo-600 underline">
          Sign up
        </Link>
      </p>
    </main>
  );
}
