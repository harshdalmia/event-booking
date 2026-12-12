import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireAdmin } from '../../middleware/requireAdmin';
import { validate } from '../../middleware/validate';
import * as eventsController from './events.controller';
import { addSeatsSchema, createEventSchema, updateEventSchema } from './events.schemas';

export const eventsRouter = Router();

eventsRouter.get('/', eventsController.list);
// Must come before '/:id', or "search" would be treated as an id.
eventsRouter.get('/search', eventsController.search);
eventsRouter.get('/:id', eventsController.getOne);

// Admin only. requireAdmin runs before validate, so non-admins get 403 regardless of body.
eventsRouter.post('/', authenticate, requireAdmin, validate(createEventSchema), eventsController.create);
eventsRouter.patch('/:id', authenticate, requireAdmin, validate(updateEventSchema), eventsController.update);
eventsRouter.post('/:id/seats', authenticate, requireAdmin, validate(addSeatsSchema), eventsController.addSeats);
eventsRouter.delete('/:id', authenticate, requireAdmin, eventsController.remove);
