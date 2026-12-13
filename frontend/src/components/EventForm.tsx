import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Event, EventInput } from '../api/events';
import { CATEGORIES, categoryLabel, type CategoryValue } from '../lib/format';

// Inputs hold strings; they're converted to numbers and an ISO date on submit.
const baseSchema = z.object({
  eventCode: z.string().trim().min(1, { error: 'Event code is required' }).max(50),
  name: z.string().trim().min(1, { error: 'Name is required' }).max(200),
  venue: z.string().trim().min(1, { error: 'Venue is required' }).max(200),
  category: z.string().min(1, { error: 'Choose a category' }),
  startsAt: z.string().min(1, { error: 'Choose a date and time' }),
  ticketPrice: z
    .string()
    .min(1, { error: 'Enter a price' })
    .refine((v) => Number(v) >= 0, { error: 'Price must be 0 or more' }),
});

const createSchema = baseSchema.extend({
  seatsAvailable: z
    .string()
    .min(1, { error: 'Enter the number of seats' })
    .refine((v) => Number.isInteger(Number(v)) && Number(v) >= 0, {
      error: 'Seats must be a whole number, 0 or more',
    }),
});

type FormValues = z.infer<typeof createSchema>;

/** ISO → the "YYYY-MM-DDTHH:mm" a datetime-local input expects, in the admin's time zone. */
function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface Props {
  /** Present when editing. Edits have no seats field: seats only change through "Add seats". */
  event?: Event;
  onSubmit: (input: EventInput | Omit<EventInput, 'seatsAvailable'>) => void;
  onCancel: () => void;
  isSubmitting: boolean;
  serverError: string | null;
}

export function EventForm({ event, onSubmit, onCancel, isSubmitting, serverError }: Props) {
  const isEdit = event !== undefined;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    // In edit mode the seats field doesn't exist, so it isn't validated.
    resolver: zodResolver(isEdit ? (baseSchema as unknown as typeof createSchema) : createSchema),
    defaultValues: event
      ? {
          eventCode: event.eventCode,
          name: event.name,
          venue: event.venue,
          category: event.category,
          startsAt: toLocalInputValue(event.startsAt),
          ticketPrice: String(event.ticketPrice),
        }
      : { eventCode: '', name: '', venue: '', category: '', startsAt: '', ticketPrice: '', seatsAvailable: '' },
  });

  const submit = handleSubmit((values) => {
    const input = {
      eventCode: values.eventCode.trim(),
      name: values.name.trim(),
      venue: values.venue.trim(),
      category: values.category as CategoryValue,
      // datetime-local is the admin's local time; the API gets an exact moment.
      startsAt: new Date(values.startsAt).toISOString(),
      ticketPrice: Number(values.ticketPrice),
    };
    onSubmit(isEdit ? input : { ...input, seatsAvailable: Number(values.seatsAvailable) });
  });

  const field = (
    name: keyof FormValues,
    label: string,
    input: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => {
    const error = errors[name]?.message;
    return (
      <div>
        <label htmlFor={`event-${name}`} className="block text-sm font-medium">
          {label}
        </label>
        <input
          id={`event-${name}`}
          aria-invalid={!!error}
          aria-describedby={error ? `event-${name}-error` : undefined}
          className="mt-1 w-full rounded border px-3 py-2"
          {...input}
          {...register(name)}
        />
        {error && (
          <p id={`event-${name}-error`} className="mt-1 text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {serverError && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
          {serverError}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {field('eventCode', 'Event code')}
        {field('name', 'Name')}
        {field('venue', 'Venue')}

        <div>
          <label htmlFor="event-category" className="block text-sm font-medium">
            Category
          </label>
          <select
            id="event-category"
            aria-invalid={!!errors.category}
            className="mt-1 w-full rounded border px-3 py-2"
            {...register('category')}
          >
            <option value="">Choose…</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </select>
          {errors.category && <p className="mt-1 text-sm text-red-600">{errors.category.message}</p>}
        </div>

        {field('startsAt', 'Starts at', { type: 'datetime-local' })}
        {field('ticketPrice', 'Ticket price', { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' })}
        {!isEdit && field('seatsAvailable', 'Seats', { type: 'number', min: 0, step: 1 })}
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded bg-indigo-600 px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          {isSubmitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create event'}
        </button>
        <button type="button" onClick={onCancel} className="rounded border px-4 py-2">
          Cancel
        </button>
      </div>
    </form>
  );
}
