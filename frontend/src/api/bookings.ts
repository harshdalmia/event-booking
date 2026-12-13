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
  tierId: string;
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
  /** The ticket type booked, e.g. "VIP" or "General". */
  tier: { id: string; name: string };
}

export async function getMyBookings(): Promise<BookingWithEvent[]> {
  const { bookings } = await apiFetch<{ bookings: BookingWithEvent[] }>('/bookings/me');
  return bookings;
}

export async function cancelBooking(id: string): Promise<Booking> {
  const { booking } = await apiFetch<{ booking: Booking }>(`/bookings/${id}/cancel`, { method: 'PATCH' });
  return booking;
}

/** tierId is needed only when the event has more than one tier. */
export async function createBooking(input: { eventId: string; tickets: number; tierId?: string }): Promise<Booking> {
  const { booking } = await apiFetch<{ booking: Booking }>('/bookings', { method: 'POST', body: input });
  return booking;
}

export interface AdminBooking extends BookingWithEvent {
  user: { id: string; name: string; email: string };
}

export interface BookingFilters {
  status?: BookingStatus | '';
  page?: number;
  pageSize?: number;
}

/** Admin only: every user's bookings. */
export async function listAllBookings({ status, page = 1, pageSize = 20 }: BookingFilters) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  return apiFetch<{
    bookings: AdminBooking[];
    pagination: { page: number; pageSize: number; total: number; totalPages: number };
  }>(`/bookings?${params}`);
}
