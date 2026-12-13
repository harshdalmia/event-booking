import { useState } from 'react';
import type { BookingStatus } from '../api/bookings';
import { AdminNav } from '../components/AdminNav';
import { controlClass, SelectField } from '../components/FormField';
import { pageShell, panel } from '../lib/ui';
import { Pagination } from '../components/Pagination';
import { useAllBookings } from '../hooks/useBookings';
import { formatDateTime, formatPrice } from '../lib/format';

const PAGE_SIZE = 20;

export function AdminBookingsPage() {
  const [status, setStatus] = useState<BookingStatus | ''>('');
  const [page, setPage] = useState(1);
  const { data, isPending, isError } = useAllBookings({ status, page, pageSize: PAGE_SIZE });

  return (
    <main className={`${pageShell} py-10 sm:py-14`}>
      <p className="kicker text-signal">Back office</p>
      <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">Admin</h1>
      <AdminNav />

      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-display text-2xl font-semibold">All bookings</h2>
        <SelectField
          id="status-filter"
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as BookingStatus | '');
            setPage(1); // a new filter starts on page 1
          }}
          className={`${controlClass} w-auto`}
        >
          <option value="">All statuses</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="CANCELLED">Cancelled</option>
        </SelectField>
      </div>

      <div className="mt-6">
        {isPending ? (
          <p role="status" className="font-mono text-sm text-ash">
            Loading bookings…
          </p>
        ) : isError ? (
          <p role="alert" className="rounded-md border-l-2 border-bad bg-bad/10 px-4 py-3 text-[#ffc2b8]">
            Could not load bookings. Please try again later.
          </p>
        ) : data.bookings.length === 0 ? (
          <p className={`${panel} border-dashed p-10 text-center text-ash`}>No bookings found.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-line bg-coal">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-char font-mono text-[11px] tracking-[0.12em] text-ash uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">User</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Event</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Tickets</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Total</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Booked</th>
                  </tr>
                </thead>
                <tbody>
                  {data.bookings.map((booking) => (
                    <tr key={booking.id} className="border-t border-line transition hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-medium">{booking.user.name}</div>
                        <div className="text-xs text-ash">{booking.user.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{booking.event.name}</div>
                        <div className="text-xs text-ash">{booking.tier.name}</div>
                      </td>
                      <td className="px-4 py-3">{booking.tickets}</td>
                      <td className="px-4 py-3">{formatPrice(booking.totalPrice)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase ${
                            booking.status === 'CANCELLED' ? 'bg-white/[0.06] text-ash' : 'bg-ok/15 text-ok'
                          }`}
                        >
                          {booking.status === 'CANCELLED' ? 'Cancelled' : 'Confirmed'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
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
