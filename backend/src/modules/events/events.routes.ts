import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireAdmin } from '../../middleware/requireAdmin';

export const eventsRouter = Router();

// Placeholder until the events backlog is implemented: only the auth guard is real.
eventsRouter.post('/', authenticate, requireAdmin, (_req, res) => {
  res.status(501).json({ message: 'Not implemented' });
});
