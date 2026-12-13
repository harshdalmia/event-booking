import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSearchParams } from 'react-router';
import type { EventFilters } from '../api/events';
import { EventCard } from '../components/EventCard';
import { InputField, SelectField } from '../components/FormField';
import { Pagination } from '../components/Pagination';
import { useEvents } from '../hooks/useEvents';
import { CATEGORIES, categoryLabel } from '../lib/format';
import { button, pageShell, panel } from '../lib/ui';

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

  const activeCategory = searchParams.get('category') ?? '';

  /** Chips filter at once: they keep the other filters but start again on page 1. */
  const pickCategory = (category: string) => {
    const next = new URLSearchParams(searchParams);
    if (category) next.set('category', category);
    else next.delete('category');
    next.delete('page');
    setSearchParams(next);
  };

  return (
    <main className={`${pageShell} py-10 sm:py-14`}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker text-signal">What&apos;s on</p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-6xl">Upcoming events</h1>
        </div>
        {data && (
          <p className="font-mono text-xs text-ash">
            {data.pagination.total} {data.pagination.total === 1 ? 'event' : 'events'}
          </p>
        )}
      </header>

      <div
        role="group"
        aria-label="Browse by category"
        className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {(['', ...CATEGORIES] as const).map((category) => {
          const pressed = activeCategory === category;
          return (
            <button
              key={category || 'all'}
              type="button"
              aria-pressed={pressed}
              onClick={() => pickCategory(category)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                pressed
                  ? 'border-bone bg-bone text-ink'
                  : 'border-line text-ash hover:border-ash/60 hover:text-bone'
              }`}
            >
              {category ? categoryLabel(category) : 'All'}
            </button>
          );
        })}
      </div>

      <form
        onSubmit={onSearch}
        noValidate
        className={`${panel} mt-4 grid grid-cols-2 gap-4 p-4 sm:p-5 md:grid-cols-6`}
      >
        <InputField
          id="q"
          label="Search events"
          type="search"
          placeholder="Name, venue or code"
          containerClassName="col-span-2"
          {...register('q')}
        />

        <SelectField id="category" label="Category" containerClassName="col-span-2 md:col-span-1" {...register('category')}>
          <option value="">All categories</option>
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {categoryLabel(category)}
            </option>
          ))}
        </SelectField>

        <InputField id="from" label="From" type="date" {...register('from')} />

        <InputField id="to" label="To" type="date" error={errors.to?.message} {...register('to')} />

        <div className="col-span-2 grid grid-cols-2 gap-2 md:col-span-1">
          <InputField
            id="minPrice"
            label="Min price"
            type="number"
            min={0}
            inputMode="decimal"
            error={errors.minPrice?.message}
            {...register('minPrice')}
          />
          <InputField
            id="maxPrice"
            label="Max price"
            type="number"
            min={0}
            inputMode="decimal"
            error={errors.maxPrice?.message}
            {...register('maxPrice')}
          />
        </div>

        <div className="col-span-2 flex gap-2 md:col-span-6">
          <button type="submit" className={button.primary}>
            Search
          </button>
          <button type="button" onClick={() => setSearchParams({})} className={button.ghost}>
            Clear filters
          </button>
        </div>
      </form>

      <section className="mt-10">
        {isPending ? (
          <div role="status">
            <span className="sr-only">Loading events…</span>
            <ul aria-hidden="true" className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="overflow-hidden rounded-lg border border-line bg-coal">
                  <div className="aspect-[16/10] animate-pulse bg-char" />
                  <div className="space-y-3 p-4">
                    <div className="h-3 w-24 animate-pulse rounded bg-char" />
                    <div className="h-5 w-3/4 animate-pulse rounded bg-char" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-char" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : isError ? (
          <p role="alert" className="rounded-md border-l-2 border-bad bg-bad/10 px-4 py-3 text-[#ffc2b8]">
            Could not load events. Please try again later.
          </p>
        ) : data.events.length === 0 ? (
          <div className={`${panel} border-dashed px-6 py-16 text-center`}>
            <p className="font-display text-2xl font-semibold">No events found.</p>
            <p className="mt-2 text-sm text-ash">Try another category or clear the filters.</p>
          </div>
        ) : (
          <>
            <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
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
