const priceFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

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
