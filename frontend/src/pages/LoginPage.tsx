import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation } from 'react-router';
import { FormMessage, InputField } from '../components/FormField';
import { AuthLayout } from '../components/AuthLayout';
import { button } from '../lib/ui';
import { useAuth } from '../hooks/useAuth';
import { errorMessage } from '../lib/errors';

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
      setServerError(errorMessage(err));
    }
  });

  return (
    <AuthLayout>
      <h1 className="mb-8 font-display text-4xl font-bold tracking-tight">Log in</h1>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {notice && !serverError && <FormMessage tone="success">{notice}</FormMessage>}
        {serverError && <FormMessage tone="error">{serverError}</FormMessage>}

        <InputField id="email" label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <InputField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          labelAside={
            <Link to="/forgot-password" className="text-[13px] text-ash underline underline-offset-4 hover:text-bone">
              Forgot password?
            </Link>
          }
          {...register('password')}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className={`${button.primary} w-full py-2.5`}
        >
          {isSubmitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>

      <p className="mt-6 text-sm text-ash">
        No account yet?{' '}
        <Link to="/register" className="font-medium text-bone underline decoration-signal underline-offset-4 hover:text-signal-hi">
          Sign up
        </Link>
      </p>
    </AuthLayout>
  );
}
