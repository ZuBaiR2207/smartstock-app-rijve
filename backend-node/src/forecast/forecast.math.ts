import { Decimal } from '../common/decimal';

/**
 * The reorder maths from DESIGN.md R13/R14, kept as pure functions so the
 * rounding is testable without a database.
 */

/** Average over the whole window, including days with no usage. */
export function averageDailyUsage(
  dailyUsage: Decimal[],
  forecastDays: number,
): Decimal {
  const total = dailyUsage.reduce(
    (sum, value) => sum.plus(value),
    new Decimal(0),
  );
  return total.div(forecastDays).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

/** R13: average daily usage x lead time + safety stock, to 2 places. */
export function reorderPoint(
  average: Decimal,
  leadTimeDays: number,
  safetyStock: Decimal.Value,
): Decimal {
  return average
    .times(leadTimeDays)
    .plus(safetyStock)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * R14: an explicit target level wins; otherwise average x (lead time + review
 * days) + safety stock, to 3 places.
 */
export function targetLevel(
  average: Decimal,
  leadTimeDays: number,
  reviewDays: number,
  safetyStock: Decimal.Value,
  explicit: Decimal.Value | null,
): Decimal {
  if (explicit !== null) {
    return new Decimal(explicit);
  }
  return average
    .times(leadTimeDays + reviewDays)
    .plus(safetyStock)
    .toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
}

/**
 * Round up to whole packs and never below the minimum order quantity. Half a
 * pack cannot be delivered, so the ceiling is deliberate.
 */
export function roundToPackAndMinimum(
  raw: Decimal,
  packSize: Decimal.Value,
  minOrderQty: Decimal.Value,
): Decimal {
  const pack = new Decimal(packSize);
  const minimum = new Decimal(minOrderQty);
  const quantity = Decimal.max(raw, minimum);
  const packs = quantity.div(pack).toDecimalPlaces(0, Decimal.ROUND_CEIL);
  return packs.times(pack).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
}

/**
 * With a full window of history the reorder point decides; without one, only an
 * explicit target level can trigger an order.
 */
export function needsOrder(
  enoughData: boolean,
  available: Decimal,
  point: Decimal,
  hasExplicitTarget: boolean,
  target: Decimal,
): boolean {
  return enoughData
    ? available.lt(point)
    : hasExplicitTarget && available.lt(target);
}
