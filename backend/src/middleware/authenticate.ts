import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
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

export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw new UnauthorizedError('Authentication required');
  }

  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(header.slice('Bearer '.length), env.JWT_SECRET);
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }

  if (typeof payload === 'string' || !payload.sub || !payload.role) {
    throw new UnauthorizedError('Invalid or expired token');
  }

  req.user = { id: payload.sub, role: payload.role as Role };
  next();
};
