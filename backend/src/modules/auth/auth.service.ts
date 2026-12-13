import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { Prisma, type User } from '@prisma/client';
import { prisma } from '../../config/db';
import { env } from '../../config/env';
import { ConflictError, UnauthorizedError, ValidationError } from '../../errors';
import { mailer } from '../../services/mailer';
import type { LoginInput, RegisterInput, ResetPasswordInput } from './auth.schemas';

const SALT_ROUNDS = 10;
const INVALID_CREDENTIALS = 'Invalid email or password';

// Compared against when the email is unknown, so both failure paths take similar time.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', SALT_ROUNDS);

export type PublicUser = Omit<User, 'passwordHash' | 'tokenVersion'>;

export function toPublicUser(user: User): PublicUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, tokenVersion, ...rest } = user;
  return rest;
}

function signToken(user: User): string {
  // role is informational only: authenticate reads the current role from the database.
  // ver must match the user's tokenVersion, or the token is rejected.
  return jwt.sign({ role: user.role, ver: user.tokenVersion }, env.JWT_SECRET, {
    subject: user.id,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export async function register(input: RegisterInput): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new ConflictError('Email is already registered');
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  try {
    const user = await prisma.user.create({
      data: { name: input.name, email: input.email, passwordHash },
    });
    return toPublicUser(user);
  } catch (err) {
    // Another request registered the same email between the check and the insert.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError('Email is already registered');
    }
    throw err;
  }
}

export async function login(input: LoginInput): Promise<{ token: string; user: PublicUser }> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const passwordMatches = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !passwordMatches) {
    throw new UnauthorizedError(INVALID_CREDENTIALS);
  }

  return { token: signToken(user), user: toPublicUser(user) };
}

export async function getMe(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new UnauthorizedError('Invalid or expired token');
  }
  return toPublicUser(user);
}

const INVALID_RESET_LINK = 'This reset link is invalid or has expired. Please request a new one.';

function hashResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Emails a single-use reset link if the account exists. Says nothing either way,
 * so the response can't be used to find out which emails are registered.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return;

  const token = randomBytes(32).toString('hex');
  await prisma.$transaction([
    // Only the newest link works.
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashResetToken(token),
        expiresAt: new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60_000),
      },
    }),
  ]);

  try {
    await mailer.sendPasswordReset(user.email, `${env.APP_URL}/reset-password?token=${token}`);
  } catch (err) {
    // Don't reveal delivery problems to the caller; that would also reveal the account exists.
    console.error('[auth] Failed to send password reset email', err);
  }
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  const tokenHash = hashResetToken(input.token);
  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    // Claim the token in one statement, so two simultaneous requests can't both use it.
    const { count } = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (count === 0) throw new ValidationError(INVALID_RESET_LINK);

    const record = await tx.passwordResetToken.findUniqueOrThrow({ where: { tokenHash } });
    // A new version logs out every existing session, including one an attacker may hold.
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
  });
}
