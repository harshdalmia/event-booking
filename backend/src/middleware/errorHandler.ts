import type { ErrorRequestHandler } from 'express';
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
