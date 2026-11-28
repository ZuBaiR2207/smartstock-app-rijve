import type { Item, ReorderOverview } from '../../api/types';
import type { StockTone } from '../../components/LevelGauge';

// R13 defines the reorder point as average daily usage x lead time + safety stock.
// The forecast overview supplies it; before that loads the safety stock stands in,
// so the list never claims stock is fine when it is not.
export function reorderPointFor(item: Item, overview?: ReorderOverview): number {
  return overview ? overview.reorderPoint : item.safetyStock;
}

export function stockTone(item: Item, overview?: ReorderOverview): StockTone {
  if (item.quantity <= 0) return 'out';
  if (item.quantity < item.safetyStock) return 'critical';
  if (item.quantity < reorderPointFor(item, overview)) return 'low';
  return 'fine';
}

const TONE_RANK: Record<StockTone, number> = { out: 0, critical: 1, low: 2, fine: 3 };

// The ledger reads top-down by urgency, not by data type (DESIGN.md section 2).
export function byUrgency(
  a: Item,
  b: Item,
  overviewFor?: (itemId: number) => ReorderOverview | undefined,
): number {
  const rank =
    TONE_RANK[stockTone(a, overviewFor?.(a.id))] -
    TONE_RANK[stockTone(b, overviewFor?.(b.id))];
  return rank !== 0 ? rank : a.nameEn.localeCompare(b.nameEn);
}

export function toneWordKey(tone: StockTone): 'out' | 'low' | 'fine' {
  if (tone === 'out') return 'out';
  if (tone === 'fine') return 'fine';
  return 'low';
}

export function formatQuantity(value: number): string {
  return new Intl.NumberFormat('en-MY', { maximumFractionDigits: 3 }).format(value);
}
