import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireAdmin } from '../../middleware/requireAdmin';
import { validate } from '../../middleware/validate';
import * as eventsController from './events.controller';
import { createEventSchema, updateEventSchema } from './events.schemas';

export const eventsRouter = Router();

eventsRouter.get('/', eventsController.list);

// Admin only. requireAdmin runs before validate, so non-admins get 403 regardless of body.
eventsRouter.post('/', authenticate, requireAdmin, validate(createEventSchema), eventsController.create);
eventsRouter.patch('/:id', authenticate, requireAdmin, validate(updateEventSchema), eventsController.update);
eventsRouter.delete('/:id', authenticate, requireAdmin, eventsController.remove);
