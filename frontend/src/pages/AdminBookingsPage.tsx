import { useState } from 'react';
import type { BookingStatus } from '../api/bookings';
import { AdminNav } from '../components/AdminNav';
import { Pagination } from '../components/Pagination';
import { useAllBookings } from '../hooks/useBookings';
import { formatDateTime, formatPrice } from '../lib/format';

const PAGE_SIZE = 20;

export function AdminBookingsPage() {
  const [status, setStatus] = useState<BookingStatus | ''>('');
  const [page, setPage] = useState(1);
  const { data, isPending, isError } = useAllBookings({ status, page, pageSize: PAGE_SIZE });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <AdminNav />

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-xl font-semibold">All bookings</h2>
        <div>
          <label htmlFor="status-filter" className="block text-sm font-medium">
            Status
          </label>
          <select
            id="status-filter"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as BookingStatus | '');
              setPage(1); // a new filter starts on page 1
            }}
            className="mt-1 rounded border px-3 py-2"
          >
            <option value="">All statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="mt-6">
        {isPending ? (
          <p role="status" className="text-gray-500">
            Loading bookings…
          </p>
        ) : isError ? (
          <p role="alert" className="rounded bg-red-50 p-3 text-red-700">
            Could not load bookings. Please try again later.
          </p>
        ) : data.bookings.length === 0 ? (
          <p className="rounded border bg-white p-6 text-center text-gray-600">No bookings found.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded border bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-3 py-2">User</th>
                    <th className="px-3 py-2">Event</th>
                    <th className="px-3 py-2">Tickets</th>
                    <th className="px-3 py-2">Total</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Booked</th>
                  </tr>
                </thead>
                <tbody>
                  {data.bookings.map((booking) => (
                    <tr key={booking.id} className="border-t">
                      <td className="px-3 py-2">
                        <div className="font-medium">{booking.user.name}</div>
                        <div className="text-xs text-gray-500">{booking.user.email}</div>
                      </td>
                      <td className="px-3 py-2">{booking.event.name}</td>
                      <td className="px-3 py-2">{booking.tickets}</td>
                      <td className="px-3 py-2">{formatPrice(booking.totalPrice)}</td>
                      <td className="px-3 py-2">{booking.status === 'CANCELLED' ? 'Cancelled' : 'Confirmed'}</td>
                      <td className="px-3 py-2">
                        <time dateTime={booking.bookedAt}>{formatDateTime(booking.bookedAt)}</time>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={data.pagination} onPageChange={setPage} />
          </>
        )}
      </div>
    </main>
  );
}
