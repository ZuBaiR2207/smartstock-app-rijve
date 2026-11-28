import { describe, expect, it } from 'vitest';

import type { ReorderSuggestion } from '../../api/types';
import { groupSuggestions, selectionSubtotal } from './grouping';

function row(overrides: Partial<ReorderSuggestion> = {}): ReorderSuggestion {
  return {
    itemId: 1,
    sku: 'CHK-01',
    nameEn: 'Chicken',
    nameMs: 'Ayam',
    unit: 'kg',
    quantity: 2,
    safetyStock: 1,
    targetLevel: null,
    averageDailyUsage: 2,
    reorderPoint: 5,
    usageDays: 7,
    enoughData: true,
    suggestedQuantity: 10,
    supplierId: 1,
    supplierName: 'Fresh Poultry',
    unitPrice: 12.5,
    leadTimeDays: 2,
    packSize: 1,
    onOrder: 0,
    hasSupplier: true,
    ...overrides,
  };
}

describe('groupSuggestions', () => {
  it('groups actionable rows by supplier and totals each group', () => {
    const grouped = groupSuggestions([
      row({ itemId: 1, suggestedQuantity: 10, unitPrice: 12.5 }),
      row({ itemId: 2, nameEn: 'Duck', suggestedQuantity: 4, unitPrice: 20 }),
      row({
        itemId: 3,
        nameEn: 'Rice',
        supplierId: 2,
        supplierName: 'Dry Goods',
        suggestedQuantity: 20,
        unitPrice: 4.2,
      }),
    ]);

    expect(grouped.groups).toHaveLength(2);
    const poultry = grouped.groups.find((group) => group.supplierId === 1);
    expect(poultry?.items).toHaveLength(2);
    expect(poultry?.subtotal).toBe(205);
    expect(grouped.groups[0].supplierName).toBe('Dry Goods');
  });

  it('keeps supplier-less rows out of the order groups', () => {
    const grouped = groupSuggestions([
      row({ itemId: 9, hasSupplier: false, supplierId: null, supplierName: null }),
      row(),
    ]);

    expect(grouped.groups).toHaveLength(1);
    expect(grouped.groups[0].items.map((entry) => entry.itemId)).toEqual([1]);
  });

  it('separates rows without enough usage history', () => {
    const grouped = groupSuggestions([
      row({ itemId: 1, enoughData: true }),
      row({ itemId: 2, enoughData: false, targetLevel: 30 }),
    ]);

    expect(grouped.notEnoughData.map((entry) => entry.itemId)).toEqual([2]);
    expect(grouped.groups[0].items).toHaveLength(2);
  });

  it('totals only the selected rows', () => {
    const rows = [
      row({ itemId: 1, suggestedQuantity: 10, unitPrice: 12.5 }),
      row({ itemId: 2, suggestedQuantity: 4, unitPrice: 20 }),
    ];

    expect(selectionSubtotal(rows, [1])).toBe(125);
    expect(selectionSubtotal(rows, [1, 2])).toBe(205);
    expect(selectionSubtotal(rows, [])).toBe(0);
  });
});
