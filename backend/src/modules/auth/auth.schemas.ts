import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email());

// bcrypt only uses the first 72 bytes
const newPassword = z.string().min(8).max(72);

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email,
  password: newPassword,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  // 32 random bytes, hex-encoded
  token: z.string().regex(/^[a-f0-9]{64}$/),
  password: newPassword,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
