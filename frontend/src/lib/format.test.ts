import { describe, expect, it } from 'vitest';
import { formatPrice } from './format';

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
