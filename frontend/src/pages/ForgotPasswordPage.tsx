import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import { forgotPasswordRequest } from '../api/auth';

const forgotSchema = z.object({
  email: z.email({ error: 'Enter a valid email address' }),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setServerError(null);
    try {
      // The server answers the same way whether or not the account exists.
      const { message } = await forgotPasswordRequest(email);
      setSentMessage(message);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    }
  });

  return (
    <main className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="mb-2 text-2xl font-semibold">Forgot your password?</h1>

      {sentMessage ? (
        <p role="status" className="rounded bg-green-50 p-3 text-sm text-green-800">
          {sentMessage}
        </p>
      ) : (
        <>
          <p className="mb-6 text-sm text-gray-600">
            Enter your email and we&apos;ll send you a link to choose a new password.
          </p>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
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

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded bg-indigo-600 py-2 font-medium text-white disabled:opacity-60"
            >
              {isSubmitting ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        </>
      )}

      <p className="mt-4 text-sm">
        <Link to="/login" className="text-indigo-600 underline">
          Back to log in
        </Link>
      </p>
    </main>
  );
}
