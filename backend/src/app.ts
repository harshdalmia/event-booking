import { resolve } from 'node:path';
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { NotFoundError } from './errors';
import { errorHandler } from './middleware/errorHandler';
import { authRouter } from './modules/auth/auth.routes';
import { bookingsRouter } from './modules/bookings/bookings.routes';
import { eventsRouter } from './modules/events/events.routes';

export interface AppOptions {
  /** Folder with the frontend build (frontend/dist). Set in production to serve the app from one URL. */
  staticDir?: string;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(
    helmet({
      contentSecurityPolicy: {
        // Event images are hosted elsewhere (e.g. Unsplash), so allow images from any https host.
        directives: { 'img-src': ["'self'", 'data:', 'https:'] },
      },
    }),
  );
  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/bookings', bookingsRouter);

  if (options.staticDir) serveFrontend(app, resolve(options.staticDir));

  app.use(() => {
    throw new NotFoundError('Route not found');
  });

  app.use(errorHandler);
  return app;
}

function serveFrontend(app: Express, dir: string): void {
  // Vite puts a content hash in every asset name, so they can be cached for good.
  // A missing asset is a 404, not the app shell: the browser asked for a script, not a page.
  app.use('/assets', express.static(resolve(dir, 'assets'), { immutable: true, maxAge: '1y' }), () => {
    throw new NotFoundError('Not found');
  });

  // Everything else that isn't an API route: favicon and other public files, then the app
  // shell for client-side routes (/events/123, /bookings...). index.html is never cached,
  // so a new deploy is picked up on the next visit.
  app.use(express.static(dir, { index: false }));
  app.get(/^(?!\/api(\/|$)).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(resolve(dir, 'index.html'));
  });
}

export const app = createApp({ staticDir: env.STATIC_DIR });
