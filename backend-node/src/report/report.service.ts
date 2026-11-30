import { Injectable } from '@nestjs/common';
import { Decimal, toJsonNumber } from '../common/decimal';
import { BusinessError } from '../common/errors';
import { addDays, klDate, klStartOfDay, klStartOfNextDay } from '../common/kl-time';
import type { PurchaseOrderStatus } from '../db/database';
import { DbService } from '../db/db.service';
import type {
  ExpiringItemResponse,
  ReportSummaryResponse,
  WasteReasonRow,
  WasteReportResponse,
} from './dto';

const OPEN_ORDERS: PurchaseOrderStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'PARTIALLY_RECEIVED',
];

@Injectable()
export class ReportService {
  constructor(private readonly db: DbService) {}

  async summary(): Promise<ReportSummaryResponse> {
    const today = klDate();
    const monthStart = klStartOfDay(`${today.slice(0, 7)}-01`);
    const now = new Date();

    const priceByItem = await this.cheapestPrices();
    const items = await this.db.db.selectFrom('items').selectAll().execute();

    let stockValue = new Decimal(0);
    const lowStock: ReportSummaryResponse['lowStock'] = [];
    for (const item of items) {
      const price = new Decimal(priceByItem.get(item.id) ?? 0);
      stockValue = stockValue.plus(new Decimal(item.quantity).times(price));

      if (new Decimal(item.quantity).lte(item.safety_stock)) {
        lowStock.push({
          itemId: Number(item.id),
          sku: item.sku,
          nameEn: item.name_en,
          unit: item.unit,
          quantity: toJsonNumber(item.quantity),
          safetyStock: toJsonNumber(item.safety_stock),
        });
      }
    }
    lowStock.sort((a, b) => new Decimal(a.quantity).comparedTo(b.quantity));

    const wasteRows = await this.db.db
      .selectFrom('stock_movements as m')
      .select(['m.item_id', 'm.quantity', 'm.reason_code'])
      .where('m.type', '=', 'WASTE')
      .where('m.created_at', '>=', monthStart)
      .where('m.created_at', '<=', now)
      .execute();

    let wasteQty = new Decimal(0);
    let wasteValue = new Decimal(0);
    const wasteByReason = new Map<string, Decimal>();
    for (const row of wasteRows) {
      const quantity = new Decimal(row.quantity).abs();
      wasteQty = wasteQty.plus(quantity);
      wasteValue = wasteValue.plus(
        quantity.times(new Decimal(priceByItem.get(Number(row.item_id)) ?? 0)),
      );
      const reason = row.reason_code ?? 'OTHER';
      wasteByReason.set(reason, (wasteByReason.get(reason) ?? new Decimal(0)).plus(quantity));
    }

    const pendingApprovalCount = await this.countOrders(['PENDING_APPROVAL']);
    const openOrderCount = await this.countOrders(OPEN_ORDERS);
    const expiringSoonCount = await this.countExpiringSoon(today);

    return {
      stockValue: toJsonNumber(stockValue.toDecimalPlaces(2)),
      wasteQtyThisMonth: toJsonNumber(wasteQty.toDecimalPlaces(3)),
      wasteValueThisMonth: toJsonNumber(wasteValue.toDecimalPlaces(2)),
      lowStockCount: lowStock.length,
      pendingApprovalCount,
      openOrderCount,
      expiringSoonCount,
      lowStock: lowStock.slice(0, 10),
      wasteByReason: sortedReasons(wasteByReason),
    };
  }

  /** Waste for any period, by reason and by day, so the report can be charted (R2). */
  async waste(from: string | null, to: string | null): Promise<WasteReportResponse> {
    const today = klDate();
    if (to !== null) assertIsoDate(to, 'to');
    if (from !== null) assertIsoDate(from, 'from');
    const end = to ?? today;
    const start = from ?? `${end.slice(0, 7)}-01`;

    const startInstant = klStartOfDay(start);
    const endInstant = klStartOfNextDay(end);

    const priceByItem = await this.cheapestPrices();
    const rows = await this.db.db
      .selectFrom('stock_movements as m')
      .select(['m.item_id', 'm.quantity', 'm.reason_code', 'm.created_at'])
      .where('m.type', '=', 'WASTE')
      .where('m.created_at', '>=', startInstant)
      // Spring Data's `Between` is inclusive at both ends; keep the same window.
      .where('m.created_at', '<=', endInstant)
      .execute();

    const byReason = new Map<string, Decimal>();
    const quantityByDay = new Map<string, Decimal>();
    const valueByDay = new Map<string, Decimal>();
    for (let date = start; date <= end; date = addDays(date, 1)) {
      quantityByDay.set(date, new Decimal(0));
      valueByDay.set(date, new Decimal(0));
    }

    let totalQty = new Decimal(0);
    let totalValue = new Decimal(0);
    for (const row of rows) {
      const quantity = new Decimal(row.quantity).abs();
      const value = quantity.times(
        new Decimal(priceByItem.get(Number(row.item_id)) ?? 0),
      );
      totalQty = totalQty.plus(quantity);
      totalValue = totalValue.plus(value);

      const reason = row.reason_code ?? 'OTHER';
      byReason.set(reason, (byReason.get(reason) ?? new Decimal(0)).plus(quantity));

      const day = klDate(row.created_at);
      quantityByDay.set(day, (quantityByDay.get(day) ?? new Decimal(0)).plus(quantity));
      valueByDay.set(day, (valueByDay.get(day) ?? new Decimal(0)).plus(value));
    }

    return {
      from: start,
      to: end,
      totalQty: toJsonNumber(totalQty.toDecimalPlaces(3)),
      totalValue: toJsonNumber(totalValue.toDecimalPlaces(2)),
      byReason: sortedReasons(byReason),
      byDay: Array.from(quantityByDay.entries()).map(([date, quantity]) => ({
        date,
        quantity: toJsonNumber(quantity.toDecimalPlaces(3)),
        value: toJsonNumber((valueByDay.get(date) ?? new Decimal(0)).toDecimalPlaces(2)),
      })),
    };
  }

  /** Perishable stock that should be used within three days (Today screen). */
  async expiring(): Promise<ExpiringItemResponse[]> {
    const today = klDate();
    const soon = addDays(today, 3);

    const rows = await this.db.db
      .selectFrom('stock_movements as m')
      .innerJoin('items as i', 'i.id', 'm.item_id')
      .select([
        'm.item_id',
        'm.quantity',
        'm.expiry_date',
        'i.name_en',
        'i.name_ms',
        'i.unit',
      ])
      .where('m.type', '=', 'IN')
      .where('m.expiry_date', 'is not', null)
      .where('m.expiry_date', '>=', today)
      .where('m.expiry_date', '<=', soon)
      .orderBy('m.expiry_date', 'asc')
      .execute();

    const merged = new Map<number, ExpiringItemResponse>();
    for (const row of rows) {
      const itemId = Number(row.item_id);
      const quantity = new Decimal(row.quantity).abs();
      const expiry = row.expiry_date as string;
      const existing = merged.get(itemId);
      if (existing === undefined) {
        merged.set(itemId, {
          itemId,
          nameEn: row.name_en,
          nameMs: row.name_ms,
          unit: row.unit,
          quantity: toJsonNumber(quantity),
          expiryDate: expiry,
        });
      } else {
        existing.quantity = toJsonNumber(new Decimal(existing.quantity).plus(quantity));
        if (expiry < existing.expiryDate) {
          existing.expiryDate = expiry;
        }
      }
    }

    return Array.from(merged.values()).sort((a, b) =>
      a.expiryDate < b.expiryDate ? -1 : a.expiryDate > b.expiryDate ? 1 : 0,
    );
  }

  /** Cheapest active-supplier price per item; preferred suppliers sort first. */
  private async cheapestPrices(): Promise<Map<number, string>> {
    const rows = await this.db.db
      .selectFrom('supplier_items as si')
      .innerJoin('suppliers as s', 's.id', 'si.supplier_id')
      .select(['si.item_id', 'si.unit_price'])
      .where('s.active', '=', true)
      .orderBy('si.preferred', 'desc')
      .orderBy('si.unit_price', 'asc')
      .execute();

    const prices = new Map<number, string>();
    for (const row of rows) {
      if (!prices.has(Number(row.item_id))) {
        prices.set(Number(row.item_id), row.unit_price);
      }
    }
    return prices;
  }

  private async countOrders(statuses: PurchaseOrderStatus[]): Promise<number> {
    const row = await this.db.db
      .selectFrom('purchase_orders')
      .select(({ fn }) => fn.countAll<string>().as('count'))
      .where('status', 'in', statuses)
      .executeTakeFirstOrThrow();
    return Number(row.count);
  }

  // Deliveries that came in recently and are close to expiring.
  private async countExpiringSoon(today: string): Promise<number> {
    const from = klStartOfDay(addDays(today, -14));
    const to = klStartOfNextDay(today);
    const soon = addDays(today, 3);

    const rows = await this.db.db
      .selectFrom('stock_movements')
      .select(['expiry_date'])
      .where('type', '=', 'IN')
      .where('created_at', '>=', from)
      .where('created_at', '<=', to)
      .execute();

    return rows.filter(
      (row) => row.expiry_date !== null && row.expiry_date <= soon,
    ).length;
  }
}

function sortedReasons(values: Map<string, Decimal>): WasteReasonRow[] {
  return Array.from(values.keys())
    .sort()
    .map((reason) => ({
      reasonCode: reason,
      quantity: toJsonNumber((values.get(reason) as Decimal).toDecimalPlaces(3)),
    }));
}

function assertIsoDate(value: string, name: string): void {
  const parsed = new Date(`${value}T00:00:00Z`);
  // Round-trip the date so 2026-02-30 is rejected instead of rolling over.
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw new BusinessError(
      `Failed to convert value of type 'java.lang.String' to required type 'java.time.LocalDate' (${name})`,
    );
  }
}
