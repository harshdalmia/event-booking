import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError } from '../api/client';
import type { Event, Tier } from '../api/events';
import { EventImage } from '../components/EventImage';
import { useAuth } from '../hooks/useAuth';
import { useCreateBooking } from '../hooks/useBookings';
import { useEvent } from '../hooks/useEvents';
import { useNow } from '../hooks/useNow';
import { errorMessage } from '../lib/errors';
import {
  categoryLabel,
  dateParts,
  formatCountdown,
  formatDateTime,
  formatPrice,
  formatSeatsLeft,
  isSellingFast,
} from '../lib/format';
import { button, pageShell, panel } from '../lib/ui';

export function EventDetailPage() {
  const { id = '' } = useParams();
  const { data: event, isPending, error } = useEvent(id);

  if (isPending) {
    return (
      <main className={`${pageShell} py-10`}>
        <p role="status" className="font-mono text-sm text-ash">
          Loading event…
        </p>
        <div aria-hidden="true" className="mt-6 aspect-[21/9] animate-pulse rounded-xl bg-coal" />
      </main>
    );
  }

  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <main className={`${pageShell} py-16`}>
        {notFound ? (
          <h1 className="font-display text-4xl font-bold">Event not found</h1>
        ) : (
          <p role="alert" className="rounded-md border-l-2 border-bad bg-bad/10 px-4 py-3 text-[#ffc2b8]">
            Could not load this event. Please try again later.
          </p>
        )}
        <BackToEvents />
      </main>
    );
  }

  const { longDate, time } = dateParts(event.startsAt);

  return (
    <main className={`${pageShell} py-8 sm:py-10`}>
      <BackToEvents />

      <div className="relative mt-5 overflow-hidden rounded-xl border border-line">
        <EventImage
          imageUrl={event.imageUrl}
          category={event.category}
          posterText="lg"
          eager
          className="aspect-[4/3] w-full sm:aspect-[21/9]"
        />
        <div className="absolute top-4 left-4 flex flex-wrap gap-2">
          <span className="rounded bg-ink/85 px-2.5 py-1 font-mono text-[11px] tracking-[0.16em] uppercase">
            {categoryLabel(event.category)}
          </span>
          {isSellingFast(event.seatsAvailable) && (
            <span className="rounded bg-signal px-2.5 py-1 font-mono text-[11px] font-semibold tracking-[0.12em] text-ink uppercase">
              Selling fast
            </span>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px] lg:gap-12">
        <article>
          <Countdown startsAt={event.startsAt} />
          <h1 className="mt-3 font-display text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">
            {event.name}
          </h1>

          {event.description && (
            <p className="mt-6 max-w-prose text-lg leading-relaxed whitespace-pre-line text-bone/85">{event.description}</p>
          )}

          <dl className="mt-8 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">
            <Detail label="When">
              <time dateTime={event.startsAt} title={formatDateTime(event.startsAt)}>
                {longDate}
              </time>
              <span className="block text-ash">{time}</span>
            </Detail>
            <Detail label="Where">{event.venue}</Detail>
            <Detail label="Price">
              {event.tiers.length > 1 && 'From '}
              {event.ticketPrice === 0 ? 'Free' : formatPrice(event.ticketPrice)}
            </Detail>
            <Detail label="Seats">{formatSeatsLeft(event.seatsAvailable)}</Detail>
          </dl>

          <p className="mt-6 font-mono text-xs text-dim">Event code {event.eventCode}</p>
        </article>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className={`${panel} p-5 sm:p-6`}>
            <p className="kicker">Tickets</p>
            {event.tiers.length > 1 ? (
              <p className="mt-1 font-display text-3xl font-bold">From {formatPrice(event.ticketPrice)}</p>
            ) : (
              <p className="mt-1 font-display text-3xl font-bold">
                {event.ticketPrice === 0 ? 'Free' : formatPrice(event.ticketPrice)}
                {event.ticketPrice > 0 && <span className="ml-1 text-base font-normal text-ash">each</span>}
              </p>
            )}
            <div className="ticket-tear -mx-5 mt-5 mb-5 sm:-mx-6" />
            <BookingSection event={event} />
          </div>
        </aside>
      </div>
    </main>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-coal px-4 py-4">
      <dt className="kicker">{label}</dt>
      <dd className="mt-1.5 text-[15px]">{children}</dd>
    </div>
  );
}

/** "Starts in 3 days, 5 hours", updated every half minute. Hidden once the event has started. */
function Countdown({ startsAt }: { startsAt: string }) {
  const now = useNow();
  const msLeft = new Date(startsAt).getTime() - now;
  if (msLeft <= 0) return null;

  return (
    <p role="timer" className="inline-flex items-center gap-2 font-mono text-xs tracking-wide text-signal">
      <span aria-hidden="true" className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-signal" />
      </span>
      Starts in {formatCountdown(msLeft)}
    </p>
  );
}

function BackToEvents() {
  return (
    <Link to="/" className="mt-4 inline-flex items-center gap-1.5 text-sm text-ash transition hover:text-bone">
      <span aria-hidden="true">←</span> Back to events
    </Link>
  );
}

/** Decides whether the visitor can book, and shows the form or the reason they can't. */
function BookingSection({ event }: { event: Event }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (new Date(event.startsAt).getTime() <= Date.now()) {
    return <p className="text-ash">This event has already started.</p>;
  }
  if (event.seatsAvailable === 0) {
    return <p className="text-ash">This event is sold out.</p>;
  }
  if (isLoading) return null;
  if (!user) {
    return (
      <div className="space-y-5">
        {event.tiers.length > 1 && <TierList tiers={event.tiers} />}
        <Link to="/login" state={{ from: location }} className={`${button.primary} w-full py-3`}>
          Log in to book
        </Link>
      </div>
    );
  }
  return <BookingForm event={event} />;
}

interface BookingValues {
  tickets: number;
}

const stepButton =
  'flex w-11 items-center justify-center text-lg text-bone transition hover:bg-white/[0.06] disabled:text-dim disabled:hover:bg-transparent';

function BookingForm({ event }: { event: Event }) {
  const createBooking = useCreateBooking();
  const [confirmation, setConfirmation] = useState<{ tickets: number; totalPrice: number } | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<BookingValues>({ defaultValues: { tickets: 1 } });

  const hasTiers = event.tiers.length > 1;
  // Start on the first tier that still has seats.
  const [tierId, setTierId] = useState(() => (event.tiers.find((t) => t.seatsAvailable > 0) ?? event.tiers[0]).id);
  const tier = event.tiers.find((t) => t.id === tierId) ?? event.tiers[0];

  const tickets = watch('tickets');
  const seats = tier.seatsAvailable;
  const showTotal = Number.isInteger(tickets) && tickets >= 1;

  const pickTier = (next: Tier) => {
    setTierId(next.id);
    // Fewer seats in the new tier: bring the count down to fit.
    if (Number.isInteger(tickets) && tickets > next.seatsAvailable) {
      setValue('tickets', next.seatsAvailable, { shouldValidate: !!errors.tickets });
    }
  };

  /** The −/+ buttons: one ticket at a time, never below 1 or above the seats left. */
  const step = (by: 1 | -1) => {
    const current = Number.isInteger(tickets) ? tickets : 0;
    const next = Math.min(Math.max(current + by, 1), seats);
    setValue('tickets', next, { shouldValidate: !!errors.tickets });
  };

  const onSubmit = handleSubmit((values) => {
    setConfirmation(null);
    createBooking.mutate(
      // The tier is only sent when there is a choice; a single tier is implied.
      { eventId: event.id, tickets: values.tickets, ...(hasTiers && { tierId: tier.id }) },
      {
        onSuccess: (booking) => {
          // Show the server's total: it is the price actually charged.
          setConfirmation({ tickets: booking.tickets, totalPrice: booking.totalPrice });
          reset({ tickets: 1 });
        },
      },
    );
  });

  const serverError = createBooking.error ? errorMessage(createBooking.error) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {confirmation && (
        <p role="status" className="rounded-md border-l-2 border-ok bg-ok/10 px-3 py-2.5 text-sm text-[#cdeccf]">
          Booked {confirmation.tickets} ticket{confirmation.tickets === 1 ? '' : 's'} for{' '}
          {formatPrice(confirmation.totalPrice)}.{' '}
          <Link to="/bookings" className="font-medium text-bone underline underline-offset-2">
            View my bookings
          </Link>
        </p>
      )}
      {serverError && (
        <p role="alert" className="rounded-md border-l-2 border-bad bg-bad/10 px-3 py-2.5 text-sm text-[#ffc2b8]">
          {serverError}
        </p>
      )}

      {hasTiers && <TierList tiers={event.tiers} selectedId={tier.id} onSelect={pickTier} />}

      <div className="flex items-end justify-between gap-4">
        <div>
          <label htmlFor="tickets" className="block text-[13px] font-medium text-ash">
            Tickets
          </label>
          <div className="mt-1.5 inline-flex h-11 overflow-hidden rounded-md border border-line focus-within:border-signal">
            <button
              type="button"
              onClick={() => step(-1)}
              disabled={Number.isInteger(tickets) && tickets <= 1}
              aria-label="Remove a ticket"
              className={stepButton}
            >
              −
            </button>
            <input
              id="tickets"
              type="number"
              min={1}
              max={seats}
              step={1}
              aria-invalid={!!errors.tickets}
              aria-describedby={errors.tickets ? 'tickets-error' : undefined}
              className="no-spin w-14 border-x border-line bg-transparent text-center font-mono text-bone focus:outline-none"
              {...register('tickets', {
                valueAsNumber: true,
                // Same rules as the backend: a whole number from 1 to the seats left.
                validate: (value) => {
                  if (Number.isNaN(value)) return 'Enter the number of tickets';
                  if (!Number.isInteger(value)) return 'Enter a whole number of tickets';
                  if (value < 1) return 'Book at least 1 ticket';
                  if (value > seats) return `Only ${seats} seat${seats === 1 ? '' : 's'} left`;
                  return true;
                },
              })}
            />
            <button
              type="button"
              onClick={() => step(1)}
              disabled={Number.isInteger(tickets) && tickets >= seats}
              aria-label="Add a ticket"
              className={stepButton}
            >
              +
            </button>
          </div>
        </div>

        {/* A preview only: the server calculates the real total. */}
        {showTotal && <p className="pb-2.5 font-mono text-sm text-bone">Total: {formatPrice(tier.price * tickets)}</p>}
      </div>

      {errors.tickets && (
        <p id="tickets-error" className="text-[13px] text-bad">
          {errors.tickets.message}
        </p>
      )}

      <button type="submit" disabled={createBooking.isPending} className={`${button.primary} w-full py-3 text-base`}>
        {createBooking.isPending ? 'Booking…' : 'Book tickets'}
      </button>
      <p className="text-center text-xs text-dim">You can cancel any time before the event starts.</p>
    </form>
  );
}

/**
 * The event's tiers as cards. With onSelect it is a radio group to pick one;
 * without, a plain list (for visitors who still need to log in).
 */
function TierList({
  tiers,
  selectedId,
  onSelect,
}: {
  tiers: Tier[];
  selectedId?: string;
  onSelect?: (tier: Tier) => void;
}) {
  const content = (tier: Tier) => (
    <span className="flex w-full items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block font-medium">{tier.name}</span>
        {tier.description && <span className="mt-0.5 block text-xs text-ash">{tier.description}</span>}
        <span className={`mt-1 block font-mono text-[11px] ${tier.seatsAvailable === 0 ? 'text-bad' : 'text-dim'}`}>
          {formatSeatsLeft(tier.seatsAvailable)}
        </span>
      </span>
      <span className="shrink-0 font-mono text-sm">{tier.price === 0 ? 'Free' : formatPrice(tier.price)}</span>
    </span>
  );

  if (!onSelect) {
    return (
      <ul aria-label="Ticket types" className="space-y-2">
        {tiers.map((tier) => (
          <li key={tier.id} className="rounded-md border border-line px-3 py-2.5">
            {content(tier)}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div>
      <p aria-hidden="true" className="mb-2 text-[13px] font-medium text-ash">
        Ticket type
      </p>
      <div role="radiogroup" aria-label="Ticket type" className="space-y-2">
        {tiers.map((tier) => {
          const soldOut = tier.seatsAvailable === 0;
          const selected = tier.id === selectedId;
          return (
            <label
              key={tier.id}
              className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 transition ${
                selected ? 'border-signal bg-signal/[0.07]' : 'border-line hover:border-ash/50'
              } ${soldOut ? 'cursor-not-allowed opacity-50' : ''}`}
            >
              <input
                type="radio"
                name="tier"
                value={tier.id}
                checked={selected}
                disabled={soldOut}
                onChange={() => onSelect(tier)}
                className="mt-1 accent-signal"
              />
              {content(tier)}
            </label>
          );
        })}
      </div>
    </div>
  );
}
