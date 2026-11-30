import {
  addDays,
  daysBetween,
  isoWeekday,
  klDate,
  klStartOfDay,
  klStartOfNextDay,
} from './kl-time';

describe('klDate', () => {
  it('uses the Kuala Lumpur day, not UTC', () => {
    // 00:30 on 30 November in KL is still 29 November in UTC.
    expect(klDate(new Date('2026-11-29T16:30:00Z'))).toBe('2026-11-30');
    expect(klDate(new Date('2026-11-29T15:59:59Z'))).toBe('2026-11-29');
  });
});

describe('klStartOfDay', () => {
  it('is 16:00 UTC the day before', () => {
    expect(klStartOfDay('2026-11-30').toISOString()).toBe('2026-11-29T16:00:00.000Z');
  });
});

describe('klStartOfNextDay', () => {
  it('is the exclusive upper bound for the day', () => {
    expect(klStartOfNextDay('2026-11-30').toISOString()).toBe('2026-11-30T16:00:00.000Z');
  });

  it('crosses a month boundary', () => {
    expect(klStartOfNextDay('2026-11-30').toISOString()).toBe('2026-11-30T16:00:00.000Z');
    expect(klStartOfNextDay('2026-12-31').toISOString()).toBe('2026-12-31T16:00:00.000Z');
  });
});

describe('addDays', () => {
  it('moves forward and back without a time zone', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('handles a leap day', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('daysBetween', () => {
  it('counts whole days', () => {
    expect(daysBetween('2026-11-01', '2026-11-30')).toBe(29);
    expect(daysBetween('2026-11-30', '2026-11-01')).toBe(-29);
  });
});

describe('isoWeekday', () => {
  it('is Monday 1 through Sunday 7, like java.time.DayOfWeek', () => {
    expect(isoWeekday('2026-11-30')).toBe(1);
    expect(isoWeekday('2026-11-29')).toBe(7);
    expect(isoWeekday('2026-11-28')).toBe(6);
  });
});
