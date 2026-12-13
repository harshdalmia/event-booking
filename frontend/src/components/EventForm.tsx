import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Event, EventInput, EventUpdate } from '../api/events';
import { CATEGORIES, categoryLabel, type CategoryValue } from '../lib/format';
import { button, smallButton } from '../lib/ui';
import { controlClass, FormMessage, InputField, SelectField } from './FormField';

export const MAX_TIERS = 5;

/** Same rule as the backend: https only, or an http image would be blocked on the https site. */
function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

// Inputs hold strings; they're converted to numbers and an ISO date on submit.
const tierSchema = z
  .object({
    /** Set for a tier that already exists (edit). New tiers have none. */
    id: z.string().optional(),
    name: z.string().trim().min(1, { error: 'Tier name is required' }).max(50),
    price: z
      .string()
      .min(1, { error: 'Enter a price' })
      .refine((v) => Number(v) >= 0, { error: 'Price must be 0 or more' }),
    seats: z.string(),
    description: z.string().trim().max(300),
  })
  .superRefine((tier, ctx) => {
    // An existing tier's seats only change through "Add seats", so only new tiers have them.
    if (tier.id) return;
    if (tier.seats === '') {
      ctx.addIssue({ code: 'custom', path: ['seats'], message: 'Enter the number of seats' });
    } else if (!Number.isInteger(Number(tier.seats)) || Number(tier.seats) < 0) {
      ctx.addIssue({ code: 'custom', path: ['seats'], message: 'Seats must be a whole number, 0 or more' });
    }
  });

const formSchema = z.object({
  eventCode: z.string().trim().min(1, { error: 'Event code is required' }).max(50),
  name: z.string().trim().min(1, { error: 'Name is required' }).max(200),
  venue: z.string().trim().min(1, { error: 'Venue is required' }).max(200),
  category: z.string().min(1, { error: 'Choose a category' }),
  startsAt: z.string().min(1, { error: 'Choose a date and time' }),
  imageUrl: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => v === '' || isHttpsUrl(v), { error: 'Image URL must be an https:// link' }),
  description: z.string().trim().max(2000),
  tiers: z
    .array(tierSchema)
    .min(1)
    .max(MAX_TIERS)
    .refine(
      (tiers) => new Set(tiers.map((t) => t.name.trim().toLowerCase())).size === tiers.length,
      { error: 'Each tier needs a different name' },
    ),
});

type FormValues = z.infer<typeof formSchema>;
type TierValues = FormValues['tiers'][number];

const NEW_TIER: TierValues = { name: '', price: '', seats: '', description: '' };

/** ISO → the "YYYY-MM-DDTHH:mm" a datetime-local input expects, in the admin's time zone. */
function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultValues(event?: Event): FormValues {
  if (!event) {
    return {
      eventCode: '',
      name: '',
      venue: '',
      category: '',
      startsAt: '',
      imageUrl: '',
      description: '',
      tiers: [{ ...NEW_TIER, name: 'General' }],
    };
  }
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: toLocalInputValue(event.startsAt),
    imageUrl: event.imageUrl ?? '',
    description: event.description ?? '',
    tiers: event.tiers.map((tier) => ({
      id: tier.id,
      name: tier.name,
      price: String(tier.price),
      seats: '',
      description: tier.description ?? '',
    })),
  };
}

interface Props {
  /** Present when editing. Existing tiers have no seats field: seats only change through "Add seats". */
  event?: Event;
  onSubmit: (input: EventInput | EventUpdate) => void;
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
    control,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: defaultValues(event) });

  // keyName: the rows' own `id` is the tier's id, so React's key goes under another name.
  const { fields, append, remove } = useFieldArray({ control, name: 'tiers', keyName: 'key' });

  const imageUrl = watch('imageUrl')?.trim() ?? '';

  const submit = handleSubmit((values) => {
    const image = values.imageUrl.trim();
    const description = values.description.trim();
    const details = {
      eventCode: values.eventCode.trim(),
      name: values.name.trim(),
      venue: values.venue.trim(),
      category: values.category as CategoryValue,
      // datetime-local is the admin's local time; the API gets an exact moment.
      startsAt: new Date(values.startsAt).toISOString(),
    };
    const newTier = (tier: TierValues) => ({
      name: tier.name.trim(),
      price: Number(tier.price),
      seatsAvailable: Number(tier.seats),
      ...(tier.description.trim() && { description: tier.description.trim() }),
    });

    if (isEdit) {
      // Emptied fields remove the image and description.
      onSubmit({
        ...details,
        imageUrl: image || null,
        description: description || null,
        tiers: values.tiers.map((tier) =>
          tier.id
            ? { id: tier.id, name: tier.name.trim(), price: Number(tier.price), description: tier.description.trim() || null }
            : newTier(tier),
        ),
      });
    } else {
      // Empty optional fields are left out altogether.
      onSubmit({
        ...details,
        ...(image && { imageUrl: image }),
        ...(description && { description }),
        tiers: values.tiers.map(newTier),
      });
    }
  });

  const field = (name: 'eventCode' | 'name' | 'venue' | 'startsAt', label: string, input: React.ComponentProps<'input'> = {}) => (
    <InputField id={`event-${name}`} label={label} error={errors[name]?.message} {...input} {...register(name)} />
  );

  const tiersError = errors.tiers?.root?.message ?? errors.tiers?.message;

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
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
      </div>

      <div>
        <label htmlFor="event-description" className="block text-[13px] font-medium text-ash">
          Description (optional)
        </label>
        <textarea
          id="event-description"
          rows={3}
          aria-invalid={!!errors.description}
          className={`${controlClass} resize-y`}
          placeholder="What should people know about this event?"
          {...register('description')}
        />
        {errors.description && <p className="mt-1.5 text-[13px] text-bad">{errors.description.message}</p>}
      </div>

      <section aria-labelledby="tiers-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h4 id="tiers-heading" className="kicker">
            Ticket tiers
          </h4>
          <button
            type="button"
            onClick={() => append({ ...NEW_TIER })}
            disabled={fields.length >= MAX_TIERS}
            className={smallButton.ghost}
          >
            Add tier
          </button>
        </div>

        {fields.map((tier, index) => {
          const tierErrors = errors.tiers?.[index];
          const existing = Boolean(tier.id);
          const id = (part: string) => `tier-${index}-${part}`;
          return (
            <fieldset key={tier.id ?? tier.key} className="rounded-md border border-line bg-ink/40 p-4">
              <legend className="sr-only">Tier {index + 1}</legend>
              <div className="mb-3 flex items-center justify-between" aria-hidden="true">
                <span className="font-mono text-[11px] tracking-[0.14em] text-signal uppercase">Tier {index + 1}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
                <InputField id={id('name')} label="Tier name" error={tierErrors?.name?.message} {...register(`tiers.${index}.name`)} />
                <InputField
                  id={id('price')}
                  label="Ticket price"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  error={tierErrors?.price?.message}
                  {...register(`tiers.${index}.price`)}
                />
                {existing ? (
                  <p className="self-end pb-2.5 text-xs text-dim">Seats: use “Add seats”</p>
                ) : (
                  <InputField
                    id={id('seats')}
                    label="Seats"
                    type="number"
                    min={0}
                    step={1}
                    error={tierErrors?.seats?.message}
                    {...register(`tiers.${index}.seats`)}
                  />
                )}
                <InputField
                  id={id('description')}
                  label="Perks (optional)"
                  placeholder="e.g. Front rows, lounge access"
                  containerClassName="sm:col-span-3"
                  error={tierErrors?.description?.message}
                  {...register(`tiers.${index}.description`)}
                />
              </div>
              {/* Existing tiers can't be removed: bookings may refer to them. */}
              {!existing && fields.length > 1 && (
                <button
                  type="button"
                  onClick={() => remove(index)}
                  aria-label={`Remove tier ${index + 1}`}
                  className={`${smallButton.dangerGhost} mt-3`}
                >
                  Remove
                </button>
              )}
            </fieldset>
          );
        })}

        {tiersError && <p className="text-[13px] text-bad">{tiersError}</p>}
      </section>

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
