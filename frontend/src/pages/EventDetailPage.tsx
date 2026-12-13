import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError } from '../api/client';
import type { Event } from '../api/events';
import { useAuth } from '../hooks/useAuth';
import { useCreateBooking } from '../hooks/useBookings';
import { useEvent } from '../hooks/useEvents';
import { categoryLabel, formatDateTime, formatPrice, formatSeatsLeft } from '../lib/format';

export function EventDetailPage() {
  const { id = '' } = useParams();
  const { data: event, isPending, error } = useEvent(id);

  if (isPending) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <p role="status" className="text-gray-500">
          Loading event…
        </p>
      </main>
    );
  }

  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        {notFound ? (
          <h1 className="text-2xl font-semibold">Event not found</h1>
        ) : (
          <p role="alert" className="rounded bg-red-50 p-3 text-red-700">
            Could not load this event. Please try again later.
          </p>
        )}
        <BackToEvents />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <BackToEvents />
      <article className="mt-4 rounded border bg-white p-6">
        <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
          {categoryLabel(event.category)}
        </span>
        <h1 className="mt-2 text-3xl font-semibold">{event.name}</h1>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
          <dt className="text-gray-500">When</dt>
          <dd>
            <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
          </dd>
          <dt className="text-gray-500">Where</dt>
          <dd>{event.venue}</dd>
          <dt className="text-gray-500">Price</dt>
          <dd>{event.ticketPrice === 0 ? 'Free' : formatPrice(event.ticketPrice)}</dd>
          <dt className="text-gray-500">Seats</dt>
          <dd>{formatSeatsLeft(event.seatsAvailable)}</dd>
        </dl>

        <div className="mt-6 border-t pt-6">
          <BookingSection event={event} />
        </div>
      </article>
    </main>
  );
}

function BackToEvents() {
  return (
    <Link to="/" className="mt-4 inline-block text-sm text-indigo-600 underline">
      ← Back to events
    </Link>
  );
}

/** Decides whether the visitor can book, and shows the form or the reason they can't. */
function BookingSection({ event }: { event: Event }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (new Date(event.startsAt).getTime() <= Date.now()) {
    return <p className="text-gray-600">This event has already started.</p>;
  }
  if (event.seatsAvailable === 0) {
    return <p className="text-gray-600">This event is sold out.</p>;
  }
  if (isLoading) return null;
  if (!user) {
    return (
      <Link
        to="/login"
        state={{ from: location }}
        className="inline-block rounded bg-indigo-600 px-4 py-2 font-medium text-white"
      >
        Log in to book
      </Link>
    );
  }
  return <BookingForm event={event} />;
}

interface BookingValues {
  tickets: number;
}

function BookingForm({ event }: { event: Event }) {
  const createBooking = useCreateBooking();
  const [confirmation, setConfirmation] = useState<{ tickets: number; totalPrice: number } | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<BookingValues>({ defaultValues: { tickets: 1 } });

  const tickets = watch('tickets');
  const seats = event.seatsAvailable;
  const showTotal = Number.isInteger(tickets) && tickets >= 1;

  const onSubmit = handleSubmit((values) => {
    setConfirmation(null);
    createBooking.mutate(
      { eventId: event.id, tickets: values.tickets },
      {
        onSuccess: (booking) => {
          // Show the server's total: it is the price actually charged.
          setConfirmation({ tickets: booking.tickets, totalPrice: booking.totalPrice });
          reset({ tickets: 1 });
        },
      },
    );
  });

  const serverError = createBooking.error
    ? createBooking.error instanceof ApiError
      ? createBooking.error.message
      : 'Something went wrong. Please try again.'
    : null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      {confirmation && (
        <p role="status" className="rounded bg-green-50 p-3 text-sm text-green-800">
          Booked {confirmation.tickets} ticket{confirmation.tickets === 1 ? '' : 's'} for{' '}
          {formatPrice(confirmation.totalPrice)}.{' '}
          <Link to="/bookings" className="underline">
            View my bookings
          </Link>
        </p>
      )}
      {serverError && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
          {serverError}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="tickets" className="block text-sm font-medium">
            Tickets
          </label>
          <input
            id="tickets"
            type="number"
            min={1}
            max={seats}
            step={1}
            aria-invalid={!!errors.tickets}
            aria-describedby={errors.tickets ? 'tickets-error' : undefined}
            className="mt-1 w-28 rounded border px-3 py-2"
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
        </div>

        {/* A preview only: the server calculates the real total. */}
        {showTotal && (
          <p className="pb-2 text-sm font-medium">Total: {formatPrice(event.ticketPrice * tickets)}</p>
        )}

        <button
          type="submit"
          disabled={createBooking.isPending}
          className="rounded bg-indigo-600 px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          {createBooking.isPending ? 'Booking…' : 'Book tickets'}
        </button>
      </div>

      {errors.tickets && (
        <p id="tickets-error" className="text-sm text-red-600">
          {errors.tickets.message}
        </p>
      )}
    </form>
  );
}
