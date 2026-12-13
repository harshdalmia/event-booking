import { useState } from 'react';
import type { Event, EventInput, EventUpdate } from '../api/events';
import { AdminNav } from '../components/AdminNav';
import { EventForm } from '../components/EventForm';
import { Pagination } from '../components/Pagination';
import { useAddSeats, useCreateEvent, useDeleteEvent, useEvents, useUpdateEvent } from '../hooks/useEvents';
import { errorMessage } from '../lib/errors';
import { formatDateTime, formatPrice } from '../lib/format';
import { button, pageShell, panel as panelClass, smallButton } from '../lib/ui';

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

  const handleSubmit = (input: EventInput | EventUpdate) => {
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
    <main className={`${pageShell} py-10 sm:py-14`}>
      <p className="kicker text-signal">Back office</p>
      <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">Admin</h1>
      <AdminNav />

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-display text-2xl font-semibold">Events</h2>
        <button onClick={() => openPanel({ mode: 'create' })} className={button.primary}>
          New event
        </button>
      </div>

      {notice && (
        <p role="status" className="mt-4 rounded-md border-l-2 border-ok bg-ok/10 px-3 py-2.5 text-sm text-[#cdeccf]">
          {notice}
        </p>
      )}
      {deleteEvent.error && (
        <p role="alert" className="mt-4 rounded-md border-l-2 border-bad bg-bad/10 px-3 py-2.5 text-sm text-[#ffc2b8]">
          {messageOf(deleteEvent.error)}
        </p>
      )}

      {panel && (
        <section aria-labelledby="event-form-heading" className={`${panelClass} mt-4 border-signal/40 p-5 sm:p-6`}>
          <h3 id="event-form-heading" className="mb-5 font-display text-xl font-semibold">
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

      <div role="group" aria-label="Show events" className="mt-6 inline-flex gap-1 rounded-lg border border-line bg-coal p-1">
        {(['upcoming', 'past'] as const).map((value) => (
          <button
            key={value}
            onClick={() => showPeriod(value)}
            aria-pressed={period === value}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
              period === value ? 'bg-bone text-ink' : 'text-ash hover:bg-white/[0.05] hover:text-bone'
            }`}
          >
            {value === 'upcoming' ? 'Upcoming' : 'Past'}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {isPending ? (
          <p role="status" className="font-mono text-sm text-ash">
            Loading events…
          </p>
        ) : isError ? (
          <p role="alert" className="rounded-md border-l-2 border-bad bg-bad/10 px-4 py-3 text-[#ffc2b8]">
            Could not load events. Please try again later.
          </p>
        ) : data.events.length === 0 ? (
          <p className={`${panelClass} border-dashed p-10 text-center text-ash`}>
            {period === 'past' ? 'No past events.' : 'No upcoming events. Create one to get started.'}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-line bg-coal">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-char font-mono text-[11px] tracking-[0.12em] text-ash uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Code</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Name</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Starts</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Venue</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Price</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Seats</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Actions</th>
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
    <tr className="border-t border-line align-top transition hover:bg-white/[0.02]">
      <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-ash">{event.eventCode}</td>
      <td className="px-4 py-3 font-medium">{event.name}</td>
      <td className="px-4 py-3 whitespace-nowrap">
        <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
      </td>
      <td className="px-4 py-3">{event.venue}</td>
      <td className="px-4 py-3 font-mono whitespace-nowrap">
        {event.tiers.length > 1 && <span className="text-ash">From </span>}
        {formatPrice(event.ticketPrice)}
      </td>
      <td className="px-4 py-3 font-mono">{event.seatsAvailable}</td>
      <td className="px-4 py-3">
        {confirmingDelete ? (
          <div className="space-y-2">
            <p className="text-bad">Delete this event? This cannot be undone.</p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setConfirmingDelete(false);
                  onDelete();
                }}
                disabled={isDeleting}
                className={smallButton.danger}
              >
                Yes, delete
              </button>
              <button onClick={() => setConfirmingDelete(false)} className={smallButton.ghost}>
                Keep event
              </button>
            </div>
          </div>
        ) : addingSeats ? (
          <AddSeatsForm event={event} onDone={() => setAddingSeats(false)} />
        ) : (
          <div className="flex gap-2">
            <button onClick={onEdit} aria-label={`Edit ${event.name}`} className={smallButton.ghost}>
              Edit
            </button>
            {canAddSeats && (
              <button
                onClick={() => setAddingSeats(true)}
                aria-label={`Add seats to ${event.name}`}
                className={smallButton.ghost}
              >
                Add seats
              </button>
            )}
            <button
              onClick={() => setConfirmingDelete(true)}
              aria-label={`Delete ${event.name}`}
              className={smallButton.dangerGhost}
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
  const [tierId, setTierId] = useState(event.tiers[0]?.id ?? '');
  const chooseTier = event.tiers.length > 1;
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
    addSeats.mutate({ id: event.id, seats, ...(chooseTier && { tierId }) }, { onSuccess: onDone });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-1">
      {chooseTier && (
        <div className="mb-2">
          <label htmlFor={`${inputId}-tier`} className="block text-xs font-medium text-ash">
            Tier
          </label>
          <select
            id={`${inputId}-tier`}
            value={tierId}
            onChange={(e) => setTierId(e.target.value)}
            className="mt-1 rounded-md border border-line bg-ink/60 px-2 py-1 text-sm focus:border-signal focus:outline-none"
          >
            {event.tiers.map((tier) => (
              <option key={tier.id} value={tier.id}>
                {tier.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <label htmlFor={inputId} className="block text-xs font-medium text-ash">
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
          className="w-20 rounded-md border border-line bg-ink/60 px-2 py-1 font-mono text-sm focus:border-signal focus:outline-none"
        />
        <button type="submit" disabled={addSeats.isPending} className={smallButton.primary}>
          Add
        </button>
        <button type="button" onClick={onDone} className={smallButton.ghost}>
          Close
        </button>
      </div>
      {(error || addSeats.error) && (
        <p className="text-xs text-bad">{error ?? messageOf(addSeats.error)}</p>
      )}
    </form>
  );
}
