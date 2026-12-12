import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import request from 'supertest';
import type { Role, User } from '@prisma/client';
import { app } from '../../src/app';
import { prisma } from './db';

export const PASSWORD = 'Password123!';

/** Insert a user directly (low bcrypt cost to keep tests fast). */
export async function createUser(role: Role = 'USER'): Promise<User> {
  return prisma.user.create({
    data: {
      name: `${role} user`,
      email: `${role.toLowerCase()}-${randomUUID()}@example.com`,
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      role,
    },
  });
}

/** Create a user with the given role and log in through the API. */
export async function loginAs(role: Role = 'USER'): Promise<{ user: User; token: string }> {
  const user = await createUser(role);
  const res = await request(app).post('/api/auth/login').send({ email: user.email, password: PASSWORD });
  return { user, token: res.body.token };
}
