/**
 * Kuala Lumpur day boundaries. Malaysia has used a fixed UTC+08:00 offset with
 * no daylight saving since 1982, so the offset is safe to hard-code; the rest of
 * the service still reads `APP_TIMEZONE` for display.
 */
const KL_OFFSET_MS = 8 * 60 * 60 * 1000;
const KL_OFFSET = '+08:00';

/** The calendar date in Kuala Lumpur at this instant, as `YYYY-MM-DD`. */
export function klDate(instant: Date = new Date()): string {
  return new Date(instant.getTime() + KL_OFFSET_MS).toISOString().slice(0, 10);
}

/** The UTC instant at which a Kuala Lumpur day starts. */
export function klStartOfDay(date: string): Date {
  return new Date(`${date}T00:00:00${KL_OFFSET}`);
}

/** The UTC instant at which the day after `date` starts (exclusive bound). */
export function klStartOfNextDay(date: string): Date {
  return klStartOfDay(addDays(date, 1));
}

/** Add days to a `YYYY-MM-DD` string without touching a time zone. */
export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Number of whole days from `from` to `to` (to - from). */
export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

/** Monday = 1 ... Sunday = 7, like java.time.DayOfWeek.getValue(). */
export function isoWeekday(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}
