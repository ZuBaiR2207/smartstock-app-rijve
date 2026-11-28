import Decimal from 'decimal.js';

// Spring's BigDecimal is exact; Postgres NUMERIC(12,3)/(12,2) rounds half away
// from zero on the way in. decimal.js is configured to do the same so a ported
// formula lands on the identical stored value.
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export type Numeric = Decimal.Value;

/** Quantities: NUMERIC(12,3). */
export function qty(value: Numeric): Decimal {
  return new Decimal(value).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
}

/** Money: NUMERIC(12,2). */
export function money(value: Numeric): Decimal {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function sum(values: Numeric[]): Decimal {
  return values.reduce<Decimal>((total, value) => total.plus(value), new Decimal(0));
}

/**
 * The only place a quantity or money value becomes a JavaScript number: at the
 * JSON boundary. Everything before that stays a Decimal.
 */
export function toJsonNumber(value: Numeric): number {
  return new Decimal(value).toNumber();
}

export function jsonNumberOrNull(value: Numeric | null | undefined): number | null {
  return value === null || value === undefined ? null : toJsonNumber(value);
}

export { Decimal };
