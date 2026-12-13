import { apiFetch } from './client';

export type BookingStatus = 'CONFIRMED' | 'CANCELLED';
export type Category = 'CONCERT' | 'CONFERENCE' | 'SPORTS' | 'THEATRE';

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  /** Fixed when the booking was made; later price changes don't affect it. */
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
}

export interface BookingWithEvent extends Booking {
  event: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category: Category;
    startsAt: string;
  };
}

export async function getMyBookings(): Promise<BookingWithEvent[]> {
  const { bookings } = await apiFetch<{ bookings: BookingWithEvent[] }>('/bookings/me');
  return bookings;
}

export async function cancelBooking(id: string): Promise<Booking> {
  const { booking } = await apiFetch<{ booking: Booking }>(`/bookings/${id}/cancel`, { method: 'PATCH' });
  return booking;
}

export async function createBooking(input: { eventId: string; tickets: number }): Promise<Booking> {
  const { booking } = await apiFetch<{ booking: Booking }>('/bookings', { method: 'POST', body: input });
  return booking;
}
