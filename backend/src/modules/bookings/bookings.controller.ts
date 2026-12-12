import type { Request, Response } from 'express';
import * as bookingsService from './bookings.service';
import { listAllBookingsQuerySchema } from './bookings.schemas';

export async function create(req: Request, res: Response): Promise<void> {
  const booking = await bookingsService.createBooking(req.user!.id, req.body);
  res.status(201).json({ booking });
}

export async function listMine(req: Request, res: Response): Promise<void> {
  const bookings = await bookingsService.listMyBookings(req.user!.id);
  res.status(200).json({ bookings });
}

export async function listAll(req: Request, res: Response): Promise<void> {
  const query = listAllBookingsQuerySchema.parse(req.query);
  res.status(200).json(await bookingsService.listAllBookings(query));
}

export async function cancel(req: Request<{ id: string }>, res: Response): Promise<void> {
  const booking = await bookingsService.cancelBooking(req.user!.id, req.params.id);
  res.status(200).json({ booking });
}
