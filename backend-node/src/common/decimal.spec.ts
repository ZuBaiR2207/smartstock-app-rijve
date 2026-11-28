import { Decimal, jsonNumberOrNull, money, qty, sum, toJsonNumber } from './decimal';

describe('decimal helpers', () => {
  it('keeps quantity scale at 3 with half-up rounding, like NUMERIC(12,3)', () => {
    expect(qty('1.2345').toFixed(3)).toBe('1.235');
    expect(qty('1.2344').toFixed(3)).toBe('1.234');
    expect(qty('2').toFixed(3)).toBe('2.000');
  });

  it('keeps money scale at 2 with half-up rounding, like NUMERIC(12,2)', () => {
    expect(money('0.125').toFixed(2)).toBe('0.13');
    expect(money('3.5').toFixed(2)).toBe('3.50');
  });

  it('adds quantities exactly, unlike binary floating point', () => {
    expect(sum(['0.1', '0.2']).toFixed(3)).toBe('0.300');
    // The same sum in JS floats is 0.30000000000000004.
    expect(0.1 + 0.2).not.toBe(0.3);
  });

  it('only becomes a JS number at the JSON boundary', () => {
    expect(toJsonNumber('12.500')).toBe(12.5);
    expect(jsonNumberOrNull(null)).toBeNull();
    expect(jsonNumberOrNull('0.001')).toBe(0.001);
  });

  it('rounds the way Postgres does when a value is stored', () => {
    // A reorder suggestion of 3.0004 must be stored as 3.000, not 3.
    const suggestion = new Decimal('3.0004');
    expect(qty(suggestion).toFixed(3)).toBe('3.000');
  });
});
