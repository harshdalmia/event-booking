import { Link } from 'react-router';
import type { Event } from '../api/events';
import { categoryLabel, dateParts, formatDateTime, formatPrice, formatSeatsLeft, isSellingFast } from '../lib/format';
import { EventImage } from './EventImage';

/** One event in the events grid, drawn as a ticket. Must be rendered inside a <ul>. */
export function EventCard({ event }: { event: Event }) {
  const soldOut = event.seatsAvailable === 0;
  const { day, month, weekdayTime } = dateParts(event.startsAt);

  return (
    <li className="group relative flex flex-col rounded-lg border border-line bg-coal transition duration-300 hover:-translate-y-1 hover:border-signal/70 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-signal">
      <div className="relative aspect-[16/10] overflow-hidden rounded-t-lg">
        <EventImage
          imageUrl={event.imageUrl}
          category={event.category}
          className="h-full w-full transition duration-500 group-hover:scale-[1.04]"
        />

        <div className="absolute top-3 left-3 rounded-md border border-line bg-ink/90 px-2.5 py-1.5 text-center leading-none">
          <span className="block font-mono text-[10px] tracking-[0.18em] text-signal uppercase">{month}</span>
          <span className="mt-1 block font-display text-2xl font-bold">{day}</span>
        </div>

        <span className="absolute top-3 right-3 rounded bg-ink/85 px-2 py-1 font-mono text-[10px] tracking-[0.16em] uppercase">
          {categoryLabel(event.category)}
        </span>
      </div>

      <div className="flex flex-1 flex-col px-4 pt-4 pb-5">
        <div className="flex items-center justify-between gap-2">
          <p className="kicker">
            <time dateTime={event.startsAt} title={formatDateTime(event.startsAt)}>
              {weekdayTime}
            </time>
          </p>
          {isSellingFast(event.seatsAvailable) && (
            <span className="rounded bg-signal px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-ink uppercase">
              Selling fast
            </span>
          )}
        </div>
        <h2 className="mt-1.5 font-display text-xl leading-snug font-semibold text-balance">
          {/* The ::after stretches the link over the whole card, so any part of it is clickable. */}
          <Link to={`/events/${event.id}`} className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none group-hover:text-signal-hi">
            {event.name}
          </Link>
        </h2>
        <p className="mt-1 text-sm text-ash">{event.venue}</p>
      </div>

      <div className="ticket-tear flex items-center justify-between px-4 py-3">
        <span className="font-display text-lg font-semibold">
          {event.tiers.length > 1 && <span className="text-sm font-normal text-ash">From </span>}
          {event.ticketPrice === 0 ? 'Free' : formatPrice(event.ticketPrice)}
        </span>
        <span className={`font-mono text-xs ${soldOut ? 'text-bad' : 'text-ash'}`}>
          {formatSeatsLeft(event.seatsAvailable)}
        </span>
      </div>
    </li>
  );
}
