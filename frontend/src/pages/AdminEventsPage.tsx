import { useState } from 'react';
import type { Event, EventInput } from '../api/events';
import { AdminNav } from '../components/AdminNav';
import { EventForm } from '../components/EventForm';
import { Pagination } from '../components/Pagination';
import { useAddSeats, useCreateEvent, useDeleteEvent, useEvents, useUpdateEvent } from '../hooks/useEvents';
import { errorMessage } from '../lib/errors';
import { formatDateTime, formatPrice } from '../lib/format';

const PAGE_SIZE = 20;

type Panel = { mode: 'create' } | { mode: 'edit'; event: Event } | null;
type Period = 'upcoming' | 'past';

function messageOf(error: unknown): string | null {
  return error ? errorMessage(error) : null;
}

export function AdminEventsPage() {
  const [period, setPeriod] = useState<Period>('upcoming');
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, isPending, isError } = useEvents({
    // Upcoming is the API's default, so it's left out of the request.
    period: period === 'past' ? 'past' : undefined,
    page,
    pageSize: PAGE_SIZE,
  });

  const showPeriod = (next: Period) => {
    setPeriod(next);
    setPage(1);
  };
  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent();
  const deleteEvent = useDeleteEvent();

  const openPanel = (next: Panel) => {
    createEvent.reset();
    updateEvent.reset();
    setNotice(null);
    setPanel(next);
  };

  const handleSubmit = (input: EventInput | Omit<EventInput, 'seatsAvailable'>) => {
    if (panel?.mode === 'edit') {
      updateEvent.mutate(
        { id: panel.event.id, input },
        { onSuccess: () => (setPanel(null), setNotice('Event updated.')) },
      );
    } else {
      createEvent.mutate(input as EventInput, {
        onSuccess: () => (setPanel(null), setNotice('Event created.')),
      });
    }
  };

  const activeMutation = panel?.mode === 'edit' ? updateEvent : createEvent;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <AdminNav />

      <div className="mt-6 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Events</h2>
        <button
          onClick={() => openPanel({ mode: 'create' })}
          className="rounded bg-indigo-600 px-4 py-2 font-medium text-white"
        >
          New event
        </button>
      </div>

      {notice && (
        <p role="status" className="mt-4 rounded bg-green-50 p-3 text-sm text-green-800">
          {notice}
        </p>
      )}
      {deleteEvent.error && (
        <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">
          {messageOf(deleteEvent.error)}
        </p>
      )}

      {panel && (
        <section aria-labelledby="event-form-heading" className="mt-4 rounded border bg-white p-4">
          <h3 id="event-form-heading" className="mb-4 text-lg font-semibold">
            {panel.mode === 'edit' ? `Edit ${panel.event.name}` : 'New event'}
          </h3>
          <EventForm
            // A new key resets the form when switching between events.
            key={panel.mode === 'edit' ? panel.event.id : 'new'}
            event={panel.mode === 'edit' ? panel.event : undefined}
            onSubmit={handleSubmit}
            onCancel={() => setPanel(null)}
            isSubmitting={activeMutation.isPending}
            serverError={messageOf(activeMutation.error)}
          />
        </section>
      )}

      <div role="group" aria-label="Show events" className="mt-6 inline-flex rounded border bg-white">
        {(['upcoming', 'past'] as const).map((value) => (
          <button
            key={value}
            onClick={() => showPeriod(value)}
            aria-pressed={period === value}
            className={`px-4 py-1.5 text-sm ${period === value ? 'bg-indigo-600 text-white' : 'hover:bg-gray-50'}`}
          >
            {value === 'upcoming' ? 'Upcoming' : 'Past'}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {isPending ? (
          <p role="status" className="text-gray-500">
            Loading events…
          </p>
        ) : isError ? (
          <p role="alert" className="rounded bg-red-50 p-3 text-red-700">
            Could not load events. Please try again later.
          </p>
        ) : data.events.length === 0 ? (
          <p className="rounded border bg-white p-6 text-center text-gray-600">
            {period === 'past' ? 'No past events.' : 'No upcoming events. Create one to get started.'}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded border bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Starts</th>
                    <th className="px-3 py-2">Venue</th>
                    <th className="px-3 py-2">Price</th>
                    <th className="px-3 py-2">Seats</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      canAddSeats={period === 'upcoming'}
                      onEdit={() => openPanel({ mode: 'edit', event })}
                      onDelete={() => {
                        setNotice(null);
                        deleteEvent.mutate(event.id);
                      }}
                      isDeleting={deleteEvent.isPending && deleteEvent.variables === event.id}
                    />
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

function EventRow({
  event,
  canAddSeats,
  onEdit,
  onDelete,
  isDeleting,
}: {
  event: Event;
  /** Adding seats to an event that has already happened makes no sense. */
  canAddSeats: boolean;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [addingSeats, setAddingSeats] = useState(false);

  return (
    <tr className="border-t align-top">
      <td className="px-3 py-2 font-mono text-xs">{event.eventCode}</td>
      <td className="px-3 py-2 font-medium">{event.name}</td>
      <td className="px-3 py-2">
        <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
      </td>
      <td className="px-3 py-2">{event.venue}</td>
      <td className="px-3 py-2">{formatPrice(event.ticketPrice)}</td>
      <td className="px-3 py-2">{event.seatsAvailable}</td>
      <td className="px-3 py-2">
        {confirmingDelete ? (
          <div className="space-y-2">
            <p>Delete this event? This cannot be undone.</p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setConfirmingDelete(false);
                  onDelete();
                }}
                disabled={isDeleting}
                className="rounded bg-red-600 px-2 py-1 text-white"
              >
                Yes, delete
              </button>
              <button onClick={() => setConfirmingDelete(false)} className="rounded border px-2 py-1">
                Keep event
              </button>
            </div>
          </div>
        ) : addingSeats ? (
          <AddSeatsForm event={event} onDone={() => setAddingSeats(false)} />
        ) : (
          <div className="flex flex-wrap gap-2">
            <button onClick={onEdit} aria-label={`Edit ${event.name}`} className="rounded border px-2 py-1">
              Edit
            </button>
            {canAddSeats && (
              <button
                onClick={() => setAddingSeats(true)}
                aria-label={`Add seats to ${event.name}`}
                className="rounded border px-2 py-1"
              >
                Add seats
              </button>
            )}
            <button
              onClick={() => setConfirmingDelete(true)}
              aria-label={`Delete ${event.name}`}
              className="rounded border border-red-300 px-2 py-1 text-red-700"
            >
              Delete
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}

function AddSeatsForm({ event, onDone }: { event: Event; onDone: () => void }) {
  const addSeats = useAddSeats();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputId = `add-seats-${event.id}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const seats = Number(value);
    // Same rule as the backend: a positive whole number.
    if (value === '' || !Number.isInteger(seats) || seats < 1) {
      setError('Enter a whole number of 1 or more');
      return;
    }
    setError(null);
    addSeats.mutate({ id: event.id, seats }, { onSuccess: onDone });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-1">
      <label htmlFor={inputId} className="block text-xs font-medium">
        Seats to add
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          type="number"
          min={1}
          step={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-20 rounded border px-2 py-1"
        />
        <button type="submit" disabled={addSeats.isPending} className="rounded bg-indigo-600 px-2 py-1 text-white">
          Add
        </button>
        <button type="button" onClick={onDone} className="rounded border px-2 py-1">
          Close
        </button>
      </div>
      {(error || addSeats.error) && (
        <p className="text-xs text-red-600">{error ?? messageOf(addSeats.error)}</p>
      )}
    </form>
  );
}
