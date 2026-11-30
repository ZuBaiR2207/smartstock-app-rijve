import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import type { Selectable } from 'kysely';
import { Decimal, toJsonNumber } from '../common/decimal';
import { addDays, klDate } from '../common/kl-time';
import type { ItemsTable, PurchaseOrderStatus } from '../db/database';
import { DbService } from '../db/db.service';
import { SettingsService } from '../settings/settings.service';
import {
  averageDailyUsage,
  needsOrder,
  reorderPoint,
  roundToPackAndMinimum,
  targetLevel,
} from './forecast.math';
import type {
  ReorderOverviewResponse,
  ReorderSuggestionResponse,
} from './dto';

// Orders that will still arrive, so they reduce the suggested quantity (R15).
const INCOMING: PurchaseOrderStatus[] = [
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'PARTIALLY_RECEIVED',
];

interface SupplierChoice {
  supplierId: number;
  supplierName: string;
  unitPrice: string;
  leadTimeDays: number;
  packSize: string;
  minOrderQty: string;
}

interface Row {
  item: Selectable<ItemsTable>;
  supplier: SupplierChoice | null;
  average: Decimal;
  reorderPoint: Decimal;
  onOrder: Decimal;
  target: Decimal;
  suggested: Decimal;
  usageDays: number;
  enoughData: boolean;
  nextExpiry: string | null;
}

@Injectable()
export class ForecastService {
  constructor(
    private readonly db: DbService,
    private readonly settings: SettingsService,
  ) {}

  async suggestions(): Promise<ReorderSuggestionResponse[]> {
    const rows = await this.compute();
    return rows
      .filter((row) => row.suggested.gt(0))
      .map((row) => this.toSuggestion(row));
  }

  async overview(): Promise<ReorderOverviewResponse[]> {
    const today = klDate();
    const soon = addDays(today, 3);
    const rows = await this.compute();
    return rows.map((row) => ({
      itemId: Number(row.item.id),
      averageDailyUsage: toJsonNumber(row.average),
      reorderPoint: toJsonNumber(row.reorderPoint),
      onOrder: toJsonNumber(row.onOrder),
      suggestedQuantity: toJsonNumber(row.suggested),
      enoughData: row.enoughData,
      nextExpiry: row.nextExpiry,
      expiringSoon: row.nextExpiry !== null && row.nextExpiry <= soon,
    }));
  }

  private async compute(): Promise<Row[]> {
    const settings = await this.settings.get();
    const forecastDays = settings.forecastDays;
    const today = klDate();
    const from = addDays(today, -forecastDays);
    const to = addDays(today, -1);

    const usageRows = await this.db.db
      .selectFrom('daily_usage')
      .select(['item_id', 'usage_qty'])
      .where('usage_date', '>=', from)
      .where('usage_date', '<=', to)
      .execute();

    const usageByItem = new Map<number, Decimal[]>();
    for (const row of usageRows) {
      const list = usageByItem.get(Number(row.item_id)) ?? [];
      list.push(new Decimal(row.usage_qty));
      usageByItem.set(Number(row.item_id), list);
    }

    // Preferred supplier first, then the cheapest one.
    const supplierRows = await this.db.db
      .selectFrom('supplier_items as si')
      .innerJoin('suppliers as s', 's.id', 'si.supplier_id')
      .select([
        'si.item_id',
        'si.supplier_id',
        's.name as supplier_name',
        'si.unit_price',
        'si.lead_time_days',
        'si.pack_size',
        'si.min_order_qty',
      ])
      .where('s.active', '=', true)
      .orderBy('si.preferred', 'desc')
      .orderBy('si.unit_price', 'asc')
      .execute();

    const supplierByItem = new Map<number, SupplierChoice>();
    for (const row of supplierRows) {
      const itemId = Number(row.item_id);
      if (!supplierByItem.has(itemId)) {
        supplierByItem.set(itemId, {
          supplierId: Number(row.supplier_id),
          supplierName: row.supplier_name,
          unitPrice: row.unit_price,
          leadTimeDays: Number(row.lead_time_days),
          packSize: row.pack_size,
          minOrderQty: row.min_order_qty,
        });
      }
    }

    const onOrderRows = await this.db.db
      .selectFrom('po_items as poi')
      .innerJoin('purchase_orders as po', 'po.id', 'poi.po_id')
      .select([
        'poi.item_id',
        sql<string>`sum(poi.qty_ordered - poi.qty_received)`.as('on_order'),
      ])
      .where('po.status', 'in', INCOMING)
      .groupBy('poi.item_id')
      .execute();

    const onOrder = new Map<number, Decimal>();
    for (const row of onOrderRows) {
      onOrder.set(Number(row.item_id), new Decimal(row.on_order));
    }

    const expiryRows = await this.db.db
      .selectFrom('stock_movements')
      .select([
        'item_id',
        sql<string>`min(expiry_date)`.as('expiry'),
      ])
      .where('type', '=', 'IN')
      .where('expiry_date', 'is not', null)
      .where('expiry_date', '>=', today)
      .groupBy('item_id')
      .execute();

    const expiries = new Map<number, string>();
    for (const row of expiryRows) {
      expiries.set(Number(row.item_id), row.expiry);
    }

    const items = await this.db.db.selectFrom('items').selectAll().execute();

    const result: Row[] = [];
    for (const item of items) {
      if (!item.active) continue;

      const days = usageByItem.get(Number(item.id)) ?? [];
      const average = averageDailyUsage(days, forecastDays);

      const supplier = supplierByItem.get(Number(item.id)) ?? null;
      const leadTime = supplier?.leadTimeDays ?? 1;

      // R13: reorder point = average daily usage x lead time + safety stock.
      const point = reorderPoint(average, leadTime, item.safety_stock);

      const ordered = onOrder.get(Number(item.id)) ?? new Decimal(0);
      const available = new Decimal(item.quantity).plus(ordered);
      const enoughData = days.length >= forecastDays;

      // R14: target level = average x (lead time + review days) + safety stock.
      const target = targetLevel(
        average,
        leadTime,
        item.review_days,
        item.safety_stock,
        item.target_level,
      );

      const order = needsOrder(
        enoughData,
        available,
        point,
        item.target_level !== null,
        target,
      );

      const rawSuggestion = target.minus(available);
      const suggested =
        order && rawSuggestion.gt(0)
          ? roundToPackAndMinimum(
              rawSuggestion,
              supplier?.packSize ?? 1,
              supplier?.minOrderQty ?? 0,
            )
          : new Decimal(0).toDecimalPlaces(3);

      result.push({
        item,
        supplier,
        average,
        reorderPoint: point,
        onOrder: ordered,
        target,
        suggested,
        usageDays: days.length,
        enoughData,
        nextExpiry: expiries.get(Number(item.id)) ?? null,
      });
    }
    return result;
  }

  private toSuggestion(row: Row): ReorderSuggestionResponse {
    const item = row.item;
    const supplier = row.supplier;
    return {
      itemId: Number(item.id),
      sku: item.sku,
      nameEn: item.name_en,
      nameMs: item.name_ms,
      unit: item.unit,
      quantity: toJsonNumber(item.quantity),
      safetyStock: toJsonNumber(item.safety_stock),
      targetLevel: item.target_level === null ? null : toJsonNumber(item.target_level),
      averageDailyUsage: toJsonNumber(row.average),
      reorderPoint: toJsonNumber(row.reorderPoint),
      usageDays: row.usageDays,
      enoughData: row.enoughData,
      suggestedQuantity: toJsonNumber(row.suggested),
      supplierId: supplier?.supplierId ?? null,
      supplierName: supplier?.supplierName ?? null,
      unitPrice: supplier === null ? null : toJsonNumber(supplier.unitPrice),
      leadTimeDays: supplier?.leadTimeDays ?? null,
      packSize: supplier === null ? null : toJsonNumber(supplier.packSize),
      onOrder: toJsonNumber(row.onOrder),
      hasSupplier: supplier !== null,
    };
  }
}
