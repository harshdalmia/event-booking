import { useId, useState } from 'react';
import { Link } from 'react-router';
import type { BookingWithEvent } from '../api/bookings';
import { ApiError } from '../api/client';
import { useCancelBooking, useMyBookings } from '../hooks/useBookings';
import { formatDateTime, formatPrice } from '../lib/format';

interface Groups {
  upcoming: BookingWithEvent[];
  past: BookingWithEvent[];
  cancelled: BookingWithEvent[];
}

/** Upcoming = confirmed and the event hasn't started (the backend's cut-off for cancelling). */
function groupBookings(bookings: BookingWithEvent[], now = Date.now()): Groups {
  const startsAt = (b: BookingWithEvent) => new Date(b.event.startsAt).getTime();
  const groups: Groups = { upcoming: [], past: [], cancelled: [] };

  for (const booking of bookings) {
    if (booking.status === 'CANCELLED') groups.cancelled.push(booking);
    else if (startsAt(booking) > now) groups.upcoming.push(booking);
    else groups.past.push(booking);
  }

  groups.upcoming.sort((a, b) => startsAt(a) - startsAt(b)); // soonest first
  groups.past.sort((a, b) => startsAt(b) - startsAt(a)); // most recent first
  return groups;
}

function upcomingSummary(count: number): string {
  if (count === 0) return 'You have no upcoming bookings.';
  return `You have ${count} upcoming booking${count === 1 ? '' : 's'}.`;
}

export function MyBookingsPage() {
  const { data: bookings, isPending, isError } = useMyBookings();

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold">My bookings</h1>

      {isPending ? (
        <p role="status" className="mt-6 text-gray-500">
          Loading your bookings…
        </p>
      ) : isError ? (
        <p role="alert" className="mt-6 rounded bg-red-50 p-3 text-red-700">
          Could not load your bookings. Please try again later.
        </p>
      ) : bookings.length === 0 ? (
        <div className="mt-6 rounded border bg-white p-6 text-center">
          <p>You haven&apos;t booked any events yet.</p>
          <Link to="/" className="mt-2 inline-block text-indigo-600 underline">
            Browse events
          </Link>
        </div>
      ) : (
        <BookingGroups groups={groupBookings(bookings)} />
      )}
    </main>
  );
}

function BookingGroups({ groups }: { groups: Groups }) {
  return (
    <>
      <p className="mt-2 text-gray-600">{upcomingSummary(groups.upcoming.length)}</p>
      <BookingSection title="Upcoming" bookings={groups.upcoming} canCancel />
      <BookingSection title="Past" bookings={groups.past} />
      <BookingSection title="Cancelled" bookings={groups.cancelled} />
    </>
  );
}

function BookingSection({
  title,
  bookings,
  canCancel = false,
}: {
  title: string;
  bookings: BookingWithEvent[];
  canCancel?: boolean;
}) {
  const headingId = useId();
  if (bookings.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="mt-8">
      <h2 id={headingId} className="mb-3 text-lg font-semibold">
        {title}
      </h2>
      <ul className="space-y-3">
        {bookings.map((booking) => (
          <BookingCard key={booking.id} booking={booking} canCancel={canCancel} />
        ))}
      </ul>
    </section>
  );
}

function BookingCard({ booking, canCancel }: { booking: BookingWithEvent; canCancel: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const cancel = useCancelBooking();
  const isCancelled = booking.status === 'CANCELLED';

  const errorMessage = cancel.error
    ? cancel.error instanceof ApiError
      ? cancel.error.message
      : 'Something went wrong. Please try again.'
    : null;

  return (
    <li className="rounded border bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{booking.event.name}</h3>
          <p className="text-sm text-gray-600">
            <time dateTime={booking.event.startsAt}>{formatDateTime(booking.event.startsAt)}</time> ·{' '}
            {booking.event.venue}
          </p>
          <p className="mt-1 text-sm">
            {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'} · {formatPrice(booking.totalPrice)}
          </p>
        </div>
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium ${
            isCancelled ? 'bg-gray-100 text-gray-600' : 'bg-green-100 text-green-800'
          }`}
        >
          {isCancelled ? 'Cancelled' : 'Confirmed'}
        </span>
      </div>

      {errorMessage && (
        <p role="alert" className="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">
          {errorMessage}
        </p>
      )}

      {canCancel &&
        (confirming ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span>Cancel this booking? Your seats will be released.</span>
            <button
              onClick={() => cancel.mutate(booking.id, { onSettled: () => setConfirming(false) })}
              disabled={cancel.isPending}
              className="rounded bg-red-600 px-3 py-1 text-white disabled:opacity-60"
            >
              {cancel.isPending ? 'Cancelling…' : 'Yes, cancel'}
            </button>
            <button
              onClick={() => setConfirming(false)}
              disabled={cancel.isPending}
              className="rounded border px-3 py-1"
            >
              Keep booking
            </button>
          </div>
        ) : (
          <button
            onClick={() => {
              cancel.reset();
              setConfirming(true);
            }}
            aria-label={`Cancel booking for ${booking.event.name}`}
            className="mt-3 rounded border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50"
          >
            Cancel booking
          </button>
        ))}
    </li>
  );
}
