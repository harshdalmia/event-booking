import { Router, type RequestHandler } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireAdmin } from '../../middleware/requireAdmin';
import { validate } from '../../middleware/validate';
import * as eventsController from './events.controller';
import { addSeatsSchema, createEventSchema, updateEventSchema } from './events.schemas';

export const eventsRouter = Router();

/** Lists are public, but past events (?period=past) are for admins only. */
const adminOnlyForPastEvents: RequestHandler = (req, res, next) => {
  if (req.query.period !== 'past') return next();
  // Returned so Express 5 sees authenticate's rejections (e.g. an invalid token).
  return authenticate(req, res, () => requireAdmin(req, res, next));
};

eventsRouter.get('/', adminOnlyForPastEvents, eventsController.list);
// Must come before '/:id', or "search" would be treated as an id.
eventsRouter.get('/search', adminOnlyForPastEvents, eventsController.search);
eventsRouter.get('/:id', eventsController.getOne);

// Admin only. requireAdmin runs before validate, so non-admins get 403 regardless of body.
eventsRouter.post('/', authenticate, requireAdmin, validate(createEventSchema), eventsController.create);
eventsRouter.patch('/:id', authenticate, requireAdmin, validate(updateEventSchema), eventsController.update);
eventsRouter.post('/:id/seats', authenticate, requireAdmin, validate(addSeatsSchema), eventsController.addSeats);
eventsRouter.delete('/:id', authenticate, requireAdmin, eventsController.remove);
