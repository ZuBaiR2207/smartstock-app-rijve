import { describe, expect, it } from 'vitest';

import type { Item, ReorderOverview } from '../../api/types';
import { byUrgency, reorderPointFor, stockTone } from './stock';

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 1,
    sku: 'CHK-01',
    nameEn: 'Chicken',
    nameMs: 'Ayam',
    unit: 'kg',
    categoryId: null,
    categoryName: null,
    perishable: true,
    quantity: 10,
    safetyStock: 2,
    targetLevel: null,
    reviewDays: 7,
    active: true,
    ...overrides,
  };
}

function overview(overrides: Partial<ReorderOverview> = {}): ReorderOverview {
  return {
    itemId: 1,
    averageDailyUsage: 2,
    reorderPoint: 6,
    onOrder: 0,
    suggestedQuantity: 0,
    enoughData: true,
    nextExpiry: null,
    expiringSoon: false,
    ...overrides,
  };
}

describe('stockTone', () => {
  it('uses the forecast reorder point when it is available', () => {
    const chicken = item({ quantity: 5, safetyStock: 2 });
    expect(stockTone(chicken, overview({ reorderPoint: 6 }))).toBe('low');
    expect(stockTone(chicken, overview({ reorderPoint: 4 }))).toBe('fine');
  });

  it('falls back to safety stock before the overview loads', () => {
    expect(stockTone(item({ quantity: 5 }))).toBe('fine');
    expect(stockTone(item({ quantity: 1 }))).toBe('critical');
    expect(stockTone(item({ quantity: 0 }))).toBe('out');
  });

  it('orders the ledger by urgency', () => {
    const out = item({ id: 1, nameEn: 'Eggs', quantity: 0 });
    const low = item({ id: 2, nameEn: 'Rice', quantity: 5 });
    const fine = item({ id: 3, nameEn: 'Salt', quantity: 50 });

    expect([fine, low, out].sort(byUrgency).map((row) => row.nameEn)).toEqual([
      'Eggs',
      'Rice',
      'Salt',
    ]);
  });

  it('reads the reorder point from the overview', () => {
    expect(reorderPointFor(item(), overview({ reorderPoint: 6 }))).toBe(6);
    expect(reorderPointFor(item())).toBe(2);
  });
});
