import { Link } from 'react-router';
import type { Event } from '../api/events';
import { categoryLabel, formatDateTime, formatPrice, formatSeatsLeft } from '../lib/format';

/** One event in the events grid. Must be rendered inside a <ul>. */
export function EventCard({ event }: { event: Event }) {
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
        <span className={soldOut ? 'font-medium text-red-600' : 'text-gray-600'}>{formatSeatsLeft(event.seatsAvailable)}</span>
      </div>
    </li>
  );
}
