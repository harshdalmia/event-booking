import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router';
import { forgotPasswordRequest } from '../api/auth';
import { FormMessage, InputField } from '../components/FormField';
import { AuthLayout } from '../components/AuthLayout';
import { button } from '../lib/ui';
import { errorMessage } from '../lib/errors';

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
      setServerError(errorMessage(err));
    }
  });

  return (
    <AuthLayout>
      <h1 className="mb-2 font-display text-4xl font-bold tracking-tight">Forgot your password?</h1>

      {sentMessage ? (
        <FormMessage tone="success">{sentMessage}</FormMessage>
      ) : (
        <>
          <p className="mb-8 text-sm text-ash">
            Enter your email and we&apos;ll send you a link to choose a new password.
          </p>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {serverError && <FormMessage tone="error">{serverError}</FormMessage>}

            <InputField id="email" label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />

            <button
              type="submit"
              disabled={isSubmitting}
              className={`${button.primary} w-full py-2.5`}
            >
              {isSubmitting ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        </>
      )}

      <p className="mt-6 text-sm text-ash">
        <Link to="/login" className="font-medium text-bone underline decoration-signal underline-offset-4 hover:text-signal-hi">
          Back to log in
        </Link>
      </p>
    </AuthLayout>
  );
}
