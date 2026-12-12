import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors';

/** Must run after `authenticate`. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user) {
    throw new UnauthorizedError();
  }
  if (req.user.role !== 'ADMIN') {
    throw new ForbiddenError();
  }
  next();
};
