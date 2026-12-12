import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../api/client';
import { resetPasswordRequest } from '../api/auth';

const INVALID_LINK = 'This reset link is invalid or has expired. Please request a new one.';

const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, { error: 'Password must be at least 8 characters' })
      .max(72, { error: 'Password must be at most 72 characters' }),
    confirmPassword: z.string().min(1, { error: 'Confirm your new password' }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    error: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetValues = z.infer<typeof resetSchema>;

function RequestNewLink() {
  return (
    <Link to="/forgot-password" className="text-indigo-600 underline">
      Request a new link
    </Link>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({ resolver: zodResolver(resetSchema) });

  if (!token) {
    return (
      <main className="mx-auto mt-16 max-w-sm space-y-4 px-4">
        <h1 className="text-2xl font-semibold">Reset your password</h1>
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
          {INVALID_LINK}
        </p>
        <RequestNewLink />
      </main>
    );
  }

  const onSubmit = handleSubmit(async ({ password }) => {
    setServerError(null);
    try {
      const { message } = await resetPasswordRequest({ token, password });
      navigate('/login', { replace: true, state: { message } });
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    }
  });

  const fields = [
    { name: 'password', label: 'New password' },
    { name: 'confirmPassword', label: 'Confirm new password' },
  ] as const;

  return (
    <main className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="mb-6 text-2xl font-semibold">Reset your password</h1>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {serverError && (
          <div className="space-y-2 rounded bg-red-50 p-3 text-sm">
            <p role="alert" className="text-red-700">
              {serverError}
            </p>
            <RequestNewLink />
          </div>
        )}

        {fields.map((field) => {
          const error = errors[field.name];
          return (
            <div key={field.name}>
              <label htmlFor={field.name} className="block text-sm font-medium">
                {field.label}
              </label>
              <input
                id={field.name}
                type="password"
                autoComplete="new-password"
                aria-invalid={!!error}
                aria-describedby={error ? `${field.name}-error` : undefined}
                className="mt-1 w-full rounded border px-3 py-2"
                {...register(field.name)}
              />
              {error && (
                <p id={`${field.name}-error`} className="mt-1 text-sm text-red-600">
                  {error.message}
                </p>
              )}
            </div>
          );
        })}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded bg-indigo-600 py-2 font-medium text-white disabled:opacity-60"
        >
          {isSubmitting ? 'Resetting…' : 'Reset password'}
        </button>
      </form>
    </main>
  );
}
