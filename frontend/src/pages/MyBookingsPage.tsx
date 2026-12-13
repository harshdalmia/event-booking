import { useId, useState } from 'react';
import { Link } from 'react-router';
import type { BookingWithEvent } from '../api/bookings';
import { useCancelBooking, useMyBookings } from '../hooks/useBookings';
import { errorMessage } from '../lib/errors';
import { dateParts, formatDateTime, formatPrice } from '../lib/format';
import { button, pageShell, panel, smallButton } from '../lib/ui';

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
    <main className={`${pageShell} max-w-4xl py-10 sm:py-14`}>
      <p className="kicker text-signal">Your tickets</p>
      <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">My bookings</h1>

      {isPending ? (
        <p role="status" className="mt-8 font-mono text-sm text-ash">
          Loading your bookings…
        </p>
      ) : isError ? (
        <p role="alert" className="mt-8 rounded-md border-l-2 border-bad bg-bad/10 px-4 py-3 text-[#ffc2b8]">
          Could not load your bookings. Please try again later.
        </p>
      ) : bookings.length === 0 ? (
        <div className={`${panel} mt-8 border-dashed px-6 py-16 text-center`}>
          <p className="font-display text-2xl font-semibold">You haven&apos;t booked any events yet.</p>
          <Link to="/" className={`${button.primary} mt-6`}>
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
      <p className="mt-3 text-ash">{upcomingSummary(groups.upcoming.length)}</p>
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
    <section aria-labelledby={headingId} className="mt-10">
      <h2 id={headingId} className="kicker mb-4 flex items-center gap-3 after:h-px after:flex-1 after:bg-line">
        {title}
      </h2>
      <ul className="space-y-4">
        {bookings.map((booking) => (
          <BookingCard key={booking.id} booking={booking} canCancel={canCancel} />
        ))}
      </ul>
    </section>
  );
}

/** A booking drawn as a ticket: the date on a stub at the left, the details on the right. */
function BookingCard({ booking, canCancel }: { booking: BookingWithEvent; canCancel: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const cancel = useCancelBooking();
  const isCancelled = booking.status === 'CANCELLED';
  const { day, month } = dateParts(booking.event.startsAt);

  const cancelError = cancel.error ? errorMessage(cancel.error) : null;

  return (
    <li className={`${panel} flex flex-col overflow-hidden sm:flex-row ${isCancelled ? 'opacity-60' : ''}`}>
      <div
        aria-hidden="true"
        className="flex items-center gap-3 border-b border-dashed border-line bg-char px-5 py-3 sm:w-28 sm:flex-col sm:justify-center sm:gap-0 sm:border-r sm:border-b-0 sm:py-5"
      >
        <span className="font-mono text-[11px] tracking-[0.18em] text-signal uppercase">{month}</span>
        <span className="font-display text-3xl font-bold sm:mt-1 sm:text-4xl">{day}</span>
      </div>

      <div className="flex-1 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-xl font-semibold">
              <Link to={`/events/${booking.event.id}`} className="hover:text-signal-hi">
                {booking.event.name}
              </Link>
            </h3>
            <p className="mt-1 text-sm text-ash">
              <time dateTime={booking.event.startsAt}>{formatDateTime(booking.event.startsAt)}</time> ·{' '}
              {booking.event.venue}
            </p>
            <p className="mt-2 font-mono text-sm">
              {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'} · {booking.tier.name} ·{' '}
              {formatPrice(booking.totalPrice)}
            </p>
          </div>
          <span
            className={`rounded px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase ${
              isCancelled ? 'bg-white/[0.06] text-ash' : 'bg-ok/15 text-ok'
            }`}
          >
            {isCancelled ? 'Cancelled' : 'Confirmed'}
          </span>
        </div>

        {cancelError && (
          <p role="alert" className="mt-4 rounded-md border-l-2 border-bad bg-bad/10 px-3 py-2 text-sm text-[#ffc2b8]">
            {cancelError}
          </p>
        )}

        {canCancel &&
          (confirming ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md bg-bad/[0.07] p-3 text-sm">
              <span className="mr-1">Cancel this booking? Your seats will be released.</span>
              <button
                onClick={() => cancel.mutate(booking.id, { onSettled: () => setConfirming(false) })}
                disabled={cancel.isPending}
                className={smallButton.danger}
              >
                {cancel.isPending ? 'Cancelling…' : 'Yes, cancel'}
              </button>
              <button onClick={() => setConfirming(false)} disabled={cancel.isPending} className={smallButton.ghost}>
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
              className={`${smallButton.dangerGhost} mt-4`}
            >
              Cancel booking
            </button>
          ))}
      </div>
    </li>
  );
}
