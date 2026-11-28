import type { ReorderSuggestion } from '../../api/types';

export interface SupplierGroup {
  supplierId: number | null;
  supplierName: string | null;
  items: ReorderSuggestion[];
  subtotal: number;
}

export interface GroupedSuggestions {
  groups: SupplierGroup[];
  notEnoughData: ReorderSuggestion[];
}

/** Rows that can become order lines, grouped by supplier (DESIGN.md reorder screen). */
export function groupSuggestions(rows: ReorderSuggestion[]): GroupedSuggestions {
  const actionable = rows.filter(
    (row) => row.hasSupplier && row.supplierId != null && row.suggestedQuantity > 0,
  );

  const bySupplier = new Map<number, SupplierGroup>();
  for (const row of actionable) {
    const key = row.supplierId as number;
    const group = bySupplier.get(key) ?? {
      supplierId: key,
      supplierName: row.supplierName,
      items: [],
      subtotal: 0,
    };
    group.items.push(row);
    bySupplier.set(key, group);
  }

  const groups = [...bySupplier.values()]
    .map((group) => ({
      ...group,
      subtotal: round2(
        group.items.reduce(
          (total, row) => total + row.suggestedQuantity * (row.unitPrice ?? 0),
          0,
        ),
      ),
    }))
    .sort((a, b) => (a.supplierName ?? '').localeCompare(b.supplierName ?? ''));

  return {
    groups,
    notEnoughData: actionable.filter((row) => !row.enoughData),
  };
}

export function selectionSubtotal(rows: ReorderSuggestion[], selected: number[]): number {
  return round2(
    rows
      .filter((row) => selected.includes(row.itemId))
      .reduce((total, row) => total + row.suggestedQuantity * (row.unitPrice ?? 0), 0),
  );
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
