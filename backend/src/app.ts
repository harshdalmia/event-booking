import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { NotFoundError } from './errors';
import { errorHandler } from './middleware/errorHandler';
import { authRouter } from './modules/auth/auth.routes';
import { bookingsRouter } from './modules/bookings/bookings.routes';
import { eventsRouter } from './modules/events/events.routes';

export const app = express();
app.set('trust proxy', env.TRUST_PROXY);
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/events', eventsRouter);
app.use('/api/bookings', bookingsRouter);

app.use(() => {
  throw new NotFoundError('Route not found');
});

app.use(errorHandler);
