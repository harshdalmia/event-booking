import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { resetPasswordRequest } from '../api/auth';
import { FormMessage, InputField } from '../components/FormField';
import { AuthLayout } from '../components/AuthLayout';
import { button } from '../lib/ui';
import { errorMessage } from '../lib/errors';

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
    <Link to="/forgot-password" className="font-medium text-bone underline decoration-signal underline-offset-4 hover:text-signal-hi">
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
      <AuthLayout>
        <div className="space-y-4">
          <h1 className="font-display text-4xl font-bold tracking-tight">Reset your password</h1>
          <FormMessage tone="error">{INVALID_LINK}</FormMessage>
          <RequestNewLink />
        </div>
      </AuthLayout>
    );
  }

  const onSubmit = handleSubmit(async ({ password }) => {
    setServerError(null);
    try {
      const { message } = await resetPasswordRequest({ token, password });
      navigate('/login', { replace: true, state: { message } });
    } catch (err) {
      setServerError(errorMessage(err));
    }
  });

  return (
    <AuthLayout>
      <h1 className="mb-8 font-display text-4xl font-bold tracking-tight">Reset your password</h1>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {serverError && (
          <div className="space-y-2">
            <FormMessage tone="error">{serverError}</FormMessage>
            <RequestNewLink />
          </div>
        )}

        <InputField
          id="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <InputField
          id="confirmPassword"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className={`${button.primary} w-full py-2.5`}
        >
          {isSubmitting ? 'Resetting…' : 'Reset password'}
        </button>
      </form>
    </AuthLayout>
  );
}
