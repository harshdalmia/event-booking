import 'dotenv/config';
import bcrypt from 'bcrypt';
import type { PrismaClient, User } from '@prisma/client';
import { prisma } from '../src/config/db';

export interface AdminSeed {
  name: string;
  email: string;
  password: string;
}

/**
 * The only way to create an admin: the public register endpoint always creates USERs.
 * Idempotent. If the email already exists it is promoted to ADMIN, and its password is left alone.
 */
export async function seedAdmin(client: PrismaClient, admin: AdminSeed): Promise<User> {
  const email = admin.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(admin.password, 10);

  return client.user.upsert({
    where: { email },
    create: { name: admin.name, email, passwordHash, role: 'ADMIN' },
    update: { role: 'ADMIN' },
  });
}

async function main(): Promise<void> {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set to seed the admin user');
  }
  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters');
  }

  const user = await seedAdmin(prisma, { name: process.env.ADMIN_NAME ?? 'Admin', email, password });
  console.log(`Admin ready: ${user.email}`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
