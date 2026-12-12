import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireAdmin } from '../../middleware/requireAdmin';
import { validate } from '../../middleware/validate';
import * as bookingsController from './bookings.controller';
import { createBookingSchema } from './bookings.schemas';

export const bookingsRouter = Router();

bookingsRouter.use(authenticate);

bookingsRouter.get('/', requireAdmin, bookingsController.listAll);
bookingsRouter.post('/', validate(createBookingSchema), bookingsController.create);
bookingsRouter.get('/me', bookingsController.listMine);
bookingsRouter.patch('/:id/cancel', bookingsController.cancel);
