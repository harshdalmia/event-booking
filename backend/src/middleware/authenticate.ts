import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { prisma } from '../config/db';
import { env } from '../config/env';
import { UnauthorizedError } from '../errors';

export interface AuthUser {
  id: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const INVALID_TOKEN = 'Invalid or expired token';

/**
 * Checks the Bearer token, then the user it belongs to. A token stops working when the
 * user is deleted or their tokenVersion moves on (e.g. after a password reset). The role
 * comes from the database, so promotions and demotions apply to existing sessions at once.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw new UnauthorizedError('Authentication required');
  }

  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(header.slice('Bearer '.length), env.JWT_SECRET);
  } catch {
    throw new UnauthorizedError(INVALID_TOKEN);
  }

  if (typeof payload === 'string' || !payload.sub || !Number.isInteger(payload.ver)) {
    throw new UnauthorizedError(INVALID_TOKEN);
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, role: true, tokenVersion: true },
  });
  if (!user || user.tokenVersion !== payload.ver) {
    throw new UnauthorizedError(INVALID_TOKEN);
  }

  req.user = { id: user.id, role: user.role };
  next();
};
