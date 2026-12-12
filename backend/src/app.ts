import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { NotFoundError } from './errors';
import { errorHandler } from './middleware/errorHandler';
import { authRouter } from './modules/auth/auth.routes';
import { eventsRouter } from './modules/events/events.routes';

export const app = express();

app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/events', eventsRouter);

app.use(() => {
  throw new NotFoundError('Route not found');
});

app.use(errorHandler);
