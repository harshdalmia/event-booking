import { prisma } from '../../src/config/db';

export { prisma };

/** Wipe all tables between tests. Extend as new models are added. */
export async function resetDb(): Promise<void> {
  await prisma.user.deleteMany();
}
