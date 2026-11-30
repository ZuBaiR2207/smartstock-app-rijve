import { Decimal } from '../common/decimal';
import {
  averageDailyUsage,
  needsOrder,
  reorderPoint,
  roundToPackAndMinimum,
  targetLevel,
} from './forecast.math';

const d = (value: string | number) => new Decimal(value);

describe('averageDailyUsage', () => {
  it('divides by the whole window, counting quiet days as zero', () => {
    // 4 units over 7 days, not over the 3 days that had usage.
    expect(averageDailyUsage([d(1), d(0), d(2), d(0), d(0), d(0), d(1)], 7).toFixed(4)).toBe(
      '0.5714',
    );
  });

  it('returns zero for an item with no usage rows', () => {
    expect(averageDailyUsage([], 7).toFixed(4)).toBe('0.0000');
  });

  it('rounds half up to four places', () => {
    expect(averageDailyUsage([d(1)], 3).toFixed(4)).toBe('0.3333');
    expect(averageDailyUsage([d(2)], 3).toFixed(4)).toBe('0.6667');
  });
});

describe('reorderPoint', () => {
  it('is average x lead time + safety stock (R13)', () => {
    expect(reorderPoint(d('1.25'), 2, d(3)).toFixed(2)).toBe('5.50');
  });

  it('rounds to two places', () => {
    expect(reorderPoint(d('1.005'), 1, d(0)).toFixed(2)).toBe('1.01');
  });
});

describe('targetLevel', () => {
  it('uses average x (lead time + review days) + safety stock (R14)', () => {
    expect(targetLevel(d('1.25'), 2, 5, d(3), null).toFixed(3)).toBe('11.750');
  });

  it('prefers an explicit target level', () => {
    expect(targetLevel(d('1.25'), 2, 5, d(3), d('10.000')).toFixed(3)).toBe('10.000');
  });

  it('rounds to three places', () => {
    expect(targetLevel(d('1.23456'), 1, 2, d(0), null).toFixed(3)).toBe('3.704');
  });
});

describe('roundToPackAndMinimum', () => {
  it('rounds up to whole packs', () => {
    expect(roundToPackAndMinimum(d('4.2'), d(2), d(0)).toFixed(3)).toBe('6.000');
  });

  it('leaves an exact multiple alone', () => {
    expect(roundToPackAndMinimum(d('4'), d(2), d(0)).toFixed(3)).toBe('4.000');
  });

  it('never goes below the minimum order quantity', () => {
    expect(roundToPackAndMinimum(d('1'), d(1), d(10)).toFixed(3)).toBe('10.000');
  });

  it('rounds the minimum up to a pack boundary too', () => {
    expect(roundToPackAndMinimum(d('1'), d(2), d(5)).toFixed(3)).toBe('6.000');
  });

  it('handles fractional pack sizes', () => {
    expect(roundToPackAndMinimum(d('1.2'), d('0.5'), d(0)).toFixed(3)).toBe('1.500');
  });

  it('treats a supplier-less item as pack size 1', () => {
    expect(roundToPackAndMinimum(d('2.2'), d(1), d(0)).toFixed(3)).toBe('3.000');
  });
});

describe('needsOrder', () => {
  it('uses the reorder point once there is a full window of data', () => {
    expect(needsOrder(true, d(5), d('5.5'), false, d(10))).toBe(true);
    expect(needsOrder(true, d('5.5'), d('5.5'), false, d(10))).toBe(false);
  });

  it('without enough data, only an explicit target level can trigger an order', () => {
    expect(needsOrder(false, d(5), d('5.5'), false, d(10))).toBe(false);
    expect(needsOrder(false, d(5), d('5.5'), true, d(10))).toBe(true);
    expect(needsOrder(false, d(10), d('5.5'), true, d(10))).toBe(false);
  });
});
