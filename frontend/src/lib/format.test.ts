import { describe, expect, it } from 'vitest';
import { formatCountdown, formatPrice } from './format';

describe('formatPrice', () => {
  it.each([
    [998, '₹998.00'],
    [49.99, '₹49.99'],
    [1234.5, '₹1,234.50'],
    [0, '₹0.00'],
  ])('formats %p as %s', (amount, expected) => {
    expect(formatPrice(amount)).toBe(expected);
  });
});

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatCountdown', () => {
  it.each([
    [3 * DAY + 5 * HOUR + 20 * MINUTE, '3 days, 5 hours'],
    [1 * DAY + 1 * HOUR, '1 day, 1 hour'],
    [2 * DAY, '2 days'],
    [5 * HOUR + 12 * MINUTE, '5 hours, 12 minutes'],
    [1 * HOUR, '1 hour'],
    [42 * MINUTE + 30_000, '42 minutes'],
    [1 * MINUTE, '1 minute'],
    [20_000, 'less than a minute'],
  ])('formats %i ms as "%s"', (ms, expected) => {
    expect(formatCountdown(ms)).toBe(expected);
  });
});
