import { prisma } from '../../src/config/db';

export { prisma };

/** Wipe all tables between tests, children first. Extend as new models are added. */
export async function resetDb(): Promise<void> {
  await prisma.passwordResetToken.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}
