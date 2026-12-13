import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Event, EventInput } from '../api/events';
import { CATEGORIES, categoryLabel, type CategoryValue } from '../lib/format';
import { button } from '../lib/ui';
import { FormMessage, InputField, SelectField } from './FormField';

/** Same rule as the backend: https only, or an http image would be blocked on the https site. */
function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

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
  imageUrl: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => v === '' || isHttpsUrl(v), { error: 'Image URL must be an https:// link' }),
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
    watch,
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
          imageUrl: event.imageUrl ?? '',
        }
      : {
          eventCode: '',
          name: '',
          venue: '',
          category: '',
          startsAt: '',
          ticketPrice: '',
          seatsAvailable: '',
          imageUrl: '',
        },
  });

  const imageUrl = watch('imageUrl')?.trim() ?? '';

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
    const image = values.imageUrl.trim();
    if (isEdit) {
      // An emptied field removes the image.
      onSubmit({ ...input, imageUrl: image || null });
    } else {
      // No image: leave the field out altogether.
      onSubmit({ ...input, seatsAvailable: Number(values.seatsAvailable), ...(image && { imageUrl: image }) });
    }
  });

  const field = (name: keyof FormValues, label: string, input: React.ComponentProps<'input'> = {}) => (
    <InputField id={`event-${name}`} label={label} error={errors[name]?.message} {...input} {...register(name)} />
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {serverError && <FormMessage tone="error">{serverError}</FormMessage>}

      <div className="grid gap-4 sm:grid-cols-2">
        {field('eventCode', 'Event code')}
        {field('name', 'Name')}
        {field('venue', 'Venue')}

        <SelectField id="event-category" label="Category" error={errors.category?.message} {...register('category')}>
          <option value="">Choose…</option>
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {categoryLabel(category)}
            </option>
          ))}
        </SelectField>

        {field('startsAt', 'Starts at', { type: 'datetime-local' })}
        {field('ticketPrice', 'Ticket price', { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' })}
        {!isEdit && field('seatsAvailable', 'Seats', { type: 'number', min: 0, step: 1 })}
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-[1fr_160px]">
        <InputField
          id="event-imageUrl"
          label="Image URL (optional)"
          type="url"
          inputMode="url"
          placeholder="https://images.unsplash.com/…"
          error={errors.imageUrl?.message}
          {...register('imageUrl')}
        />
        {isHttpsUrl(imageUrl) && <ImagePreview key={imageUrl} url={imageUrl} />}
      </div>

      <div className="flex gap-2">
        <button type="submit" disabled={isSubmitting} className={button.primary}>
          {isSubmitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create event'}
        </button>
        <button type="button" onClick={onCancel} className={button.ghost}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** A small preview of the image link, so a wrong link is spotted before saving. */
function ImagePreview({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);

  return failed ? (
    <p className="mt-6 rounded-md border border-dashed border-bad/50 p-3 text-xs text-bad">
      This image could not be loaded. Check the link.
    </p>
  ) : (
    <img
      src={url}
      alt="Image preview"
      onError={() => setFailed(true)}
      className="mt-6 aspect-[16/10] w-full rounded-md border border-line object-cover"
    />
  );
}
