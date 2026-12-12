import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../errors';
import { env } from '../config/env';

// Express identifies error handlers by their 4 parameters, so `_next` must stay.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      message: err.message,
      ...(err.details !== undefined && { details: err.details }),
    });
    return;
  }

  // Schemas parsed directly in controllers (e.g. query strings)
  if (err instanceof ZodError) {
    res.status(400).json({
      message: 'Invalid request',
      details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
    return;
  }

  // Malformed JSON body from express.json()
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ message: 'Malformed JSON body' });
    return;
  }

  if (env.NODE_ENV !== 'test') {
    console.error(err);
  }
  res.status(500).json({ message: 'Internal server error' });
};
