import { describe, expect, it } from 'vitest';
import { decimalSumEquals, isNonNegativeDecimal, isPositiveDecimal } from './decimal';

describe('exact decimal comparisons', () => {
  it('compares fractional sums without binary floating-point rounding', () => {
    expect(decimalSumEquals('0.1', '0.2', '0.3')).toBe(true);
    expect(decimalSumEquals('1.005', '0.005', '1.010')).toBe(true);
    expect(decimalSumEquals('0.1', '0.2', '0.3001')).toBe(false);
  });

  it('rejects invalid and negative decimal quantities', () => {
    expect(isPositiveDecimal('0.0001')).toBe(true);
    expect(isPositiveDecimal('0')).toBe(false);
    expect(isNonNegativeDecimal('-0.001')).toBe(false);
    expect(isNonNegativeDecimal('bukan-angka')).toBe(false);
  });
});
