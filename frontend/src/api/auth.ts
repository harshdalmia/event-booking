import { apiFetch } from './client';

export type Role = 'USER' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  name: string;
}

export function loginRequest(input: LoginInput) {
  return apiFetch<{ token: string; user: User }>('/auth/login', { method: 'POST', body: input });
}

export function registerRequest(input: RegisterInput) {
  return apiFetch<{ user: User }>('/auth/register', { method: 'POST', body: input });
}

export async function getMe(): Promise<User> {
  const { user } = await apiFetch<{ user: User }>('/auth/me');
  return user;
}

export function forgotPasswordRequest(email: string) {
  return apiFetch<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { email } });
}

export function resetPasswordRequest(input: { token: string; password: string }) {
  return apiFetch<{ message: string }>('/auth/reset-password', { method: 'POST', body: input });
}
