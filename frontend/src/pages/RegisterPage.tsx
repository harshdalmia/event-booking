import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate } from 'react-router';
import { FormMessage, InputField } from '../components/FormField';
import { useAuth } from '../hooks/useAuth';
import { errorMessage } from '../lib/errors';

// Mirrors the backend rules so most mistakes are caught before a request is sent.
const registerSchema = z.object({
  name: z.string().trim().min(1, { error: 'Name is required' }).max(100),
  email: z.email({ error: 'Enter a valid email address' }),
  password: z
    .string()
    .min(8, { error: 'Password must be at least 8 characters' })
    .max(72, { error: 'Password must be at most 72 characters' }),
});

type RegisterValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { user, register: registerUser } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) });

  // Covers both: already logged in, and just registered (register logs in automatically).
  if (user) return <Navigate to="/" replace />;

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await registerUser(values); // logs in, which triggers the redirect above
    } catch (err) {
      setServerError(errorMessage(err));
    }
  });

  return (
    <main className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="mb-6 text-2xl font-semibold">Create an account</h1>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {serverError && <FormMessage tone="error">{serverError}</FormMessage>}

        <InputField id="name" label="Name" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <InputField id="email" label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <InputField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded bg-indigo-600 py-2 font-medium text-white disabled:opacity-60"
        >
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      <p className="mt-4 text-sm">
        Already have an account?{' '}
        <Link to="/login" className="text-indigo-600 underline">
          Log in
        </Link>
      </p>
    </main>
  );
}
