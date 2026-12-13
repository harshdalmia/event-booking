const priceFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const dayFormatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric' });
const monthFormatter = new Intl.DateTimeFormat('en-IN', { month: 'short' });
const weekdayTimeFormatter = new Intl.DateTimeFormat('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const longDateFormatter = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const timeFormatter = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

/** 1234.5 → "₹1,234.50" */
export function formatPrice(amount: number): string {
  return priceFormatter.format(amount);
}

/** ISO string → "12 Jan 2027, 7:30 pm" in the viewer's time zone. */
export function formatDateTime(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
}

const CATEGORY_LABELS = {
  CONCERT: 'Concert',
  CONFERENCE: 'Conference',
  SPORTS: 'Sports',
  THEATRE: 'Theatre',
} as const;

export type CategoryValue = keyof typeof CATEGORY_LABELS;

export const CATEGORIES = Object.keys(CATEGORY_LABELS) as CategoryValue[];

export function categoryLabel(category: CategoryValue): string {
  return CATEGORY_LABELS[category];
}

/** 0 → "Sold out", 1 → "1 seat left", 40 → "40 seats left" */
export function formatSeatsLeft(seats: number): string {
  if (seats === 0) return 'Sold out';
  return `${seats} seat${seats === 1 ? '' : 's'} left`;
}

/** The parts of a date shown on a ticket: "23", "Jan", "Sat, 7:00 pm". */
export function dateParts(iso: string) {
  const date = new Date(iso);
  return {
    day: dayFormatter.format(date),
    month: monthFormatter.format(date),
    weekdayTime: weekdayTimeFormatter.format(date),
    longDate: longDateFormatter.format(date),
    time: timeFormatter.format(date),
  };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** Time left until an event, in the two largest units: "3 days, 5 hours", "42 minutes". */
export function formatCountdown(ms: number): string {
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);

  if (days > 0) return hours > 0 ? `${plural(days, 'day')}, ${plural(hours, 'hour')}` : plural(days, 'day');
  if (hours > 0) return minutes > 0 ? `${plural(hours, 'hour')}, ${plural(minutes, 'minute')}` : plural(hours, 'hour');
  if (minutes > 0) return plural(minutes, 'minute');
  return 'less than a minute';
}

/** Few enough seats left to say so. */
export function isSellingFast(seats: number): boolean {
  return seats > 0 && seats <= 10;
}
