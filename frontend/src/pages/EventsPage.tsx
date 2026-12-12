import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useSearchParams } from 'react-router';
import type { Event, EventFilters, Pagination as PaginationInfo } from '../api/events';
import { useEvents } from '../hooks/useEvents';
import { CATEGORIES, categoryLabel, formatDateTime, formatPrice } from '../lib/format';

const PAGE_SIZE = 12;

const FILTER_KEYS = ['q', 'category', 'from', 'to', 'minPrice', 'maxPrice'] as const;

const optionalPrice = z
  .string()
  .refine((v) => v === '' || Number(v) >= 0, { error: 'Enter a price of 0 or more' });

// Same range rules as the backend, so obvious mistakes never reach the server.
const filtersSchema = z
  .object({
    q: z.string(),
    category: z.string(),
    from: z.string(),
    to: z.string(),
    minPrice: optionalPrice,
    maxPrice: optionalPrice,
  })
  .refine((v) => !v.minPrice || !v.maxPrice || Number(v.minPrice) <= Number(v.maxPrice), {
    error: "Min price can't be more than max price",
    path: ['maxPrice'],
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    error: "Start date can't be after end date",
    path: ['to'],
  });

type FilterValues = z.infer<typeof filtersSchema>;

function valuesFromParams(params: URLSearchParams): FilterValues {
  const get = (key: string) => params.get(key) ?? '';
  return {
    q: get('q'),
    category: get('category'),
    from: get('from'),
    to: get('to'),
    minPrice: get('minPrice'),
    maxPrice: get('maxPrice'),
  };
}

export function EventsPage() {
  // The URL is the single source of truth for filters and page.
  const [searchParams, setSearchParams] = useSearchParams();
  const paramsKey = searchParams.toString();

  const filters = useMemo<EventFilters>(() => {
    const values = valuesFromParams(searchParams);
    const page = Number(searchParams.get('page'));
    return {
      ...values,
      category: values.category as EventFilters['category'],
      page: Number.isInteger(page) && page > 0 ? page : 1,
      pageSize: PAGE_SIZE,
    };
    // searchParams is a new object on every render; its string form is the stable key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey]);

  const { data, isPending, isError } = useEvents(filters);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FilterValues>({
    resolver: zodResolver(filtersSchema),
    defaultValues: valuesFromParams(searchParams),
  });

  // Keep the form in step with the URL (back button, clear filters, shared links).
  useEffect(() => {
    reset(valuesFromParams(new URLSearchParams(paramsKey)));
  }, [paramsKey, reset]);

  const onSearch = handleSubmit((values) => {
    const next = new URLSearchParams();
    for (const key of FILTER_KEYS) {
      const value = values[key].trim();
      if (value) next.set(key, value);
    }
    setSearchParams(next); // no page param: a new search starts on page 1
  });

  const goToPage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    if (page > 1) next.set('page', String(page));
    else next.delete('page');
    setSearchParams(next);
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-semibold">Upcoming events</h1>

      <form onSubmit={onSearch} noValidate className="mt-6 grid gap-4 rounded border bg-white p-4 md:grid-cols-6">
        <Field label="Search events" id="q" className="md:col-span-2">
          <input id="q" type="search" placeholder="Name, venue or code" className={inputClass} {...register('q')} />
        </Field>

        <Field label="Category" id="category">
          <select id="category" className={inputClass} {...register('category')}>
            <option value="">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </select>
        </Field>

        <Field label="From" id="from">
          <input id="from" type="date" className={inputClass} {...register('from')} />
        </Field>

        <Field label="To" id="to" error={errors.to?.message}>
          <input id="to" type="date" className={inputClass} {...register('to')} />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Min price" id="minPrice" error={errors.minPrice?.message}>
            <input id="minPrice" type="number" min={0} inputMode="decimal" className={inputClass} {...register('minPrice')} />
          </Field>
          <Field label="Max price" id="maxPrice" error={errors.maxPrice?.message}>
            <input id="maxPrice" type="number" min={0} inputMode="decimal" className={inputClass} {...register('maxPrice')} />
          </Field>
        </div>

        <div className="flex gap-2 md:col-span-6">
          <button type="submit" className="rounded bg-indigo-600 px-4 py-2 font-medium text-white">
            Search
          </button>
          <button type="button" onClick={() => setSearchParams({})} className="rounded border px-4 py-2">
            Clear filters
          </button>
        </div>
      </form>

      <section className="mt-8">
        {isPending ? (
          <p role="status" className="text-gray-500">
            Loading events…
          </p>
        ) : isError ? (
          <p role="alert" className="rounded bg-red-50 p-3 text-red-700">
            Could not load events. Please try again later.
          </p>
        ) : data.events.length === 0 ? (
          <p className="rounded border bg-white p-6 text-center text-gray-600">No events found.</p>
        ) : (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.events.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </ul>
            <Pagination pagination={data.pagination} onPageChange={goToPage} />
          </>
        )}
      </section>
    </main>
  );
}

const inputClass = 'mt-1 w-full rounded border px-3 py-2';

function Field({
  label,
  id,
  error,
  className = '',
  children,
}: {
  label: string;
  id: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}

function seatsText(seats: number): string {
  if (seats === 0) return 'Sold out';
  return `${seats} seat${seats === 1 ? '' : 's'} left`;
}

function EventCard({ event }: { event: Event }) {
  const soldOut = event.seatsAvailable === 0;

  return (
    <li className="flex flex-col rounded border bg-white p-4">
      <span className="self-start rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
        {categoryLabel(event.category)}
      </span>
      <h2 className="mt-2 text-lg font-semibold">
        <Link to={`/events/${event.id}`} className="hover:text-indigo-600">
          {event.name}
        </Link>
      </h2>
      <p className="text-sm text-gray-600">
        <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
      </p>
      <p className="text-sm text-gray-600">{event.venue}</p>
      <div className="mt-auto flex items-center justify-between pt-4 text-sm">
        <span className="font-semibold">{event.ticketPrice === 0 ? 'Free' : formatPrice(event.ticketPrice)}</span>
        <span className={soldOut ? 'font-medium text-red-600' : 'text-gray-600'}>{seatsText(event.seatsAvailable)}</span>
      </div>
    </li>
  );
}

function Pagination({
  pagination,
  onPageChange,
}: {
  pagination: PaginationInfo;
  onPageChange: (page: number) => void;
}) {
  const { page, totalPages } = pagination;
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-4">
      <button
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
        className="rounded border px-3 py-1 disabled:opacity-40"
      >
        Previous
      </button>
      <span className="text-sm">
        Page {page} of {totalPages}
      </span>
      <button
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages}
        className="rounded border px-3 py-1 disabled:opacity-40"
      >
        Next
      </button>
    </nav>
  );
}
