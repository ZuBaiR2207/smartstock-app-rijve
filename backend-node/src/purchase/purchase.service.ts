import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { BusinessError, ConflictError, NotFoundError } from '../common/errors';
import { Decimal, qty, toJsonNumber } from '../common/decimal';
import { klDate } from '../common/kl-time';
import type { AuthUser } from '../auth/password';
import type { Database, PurchaseOrderStatus } from '../db/database';
import { DbService } from '../db/db.service';
import { ForecastService } from '../forecast/forecast.service';
import { StockService } from '../stock/stock.service';
import type {
  CreatePurchaseOrderRequest,
  FromSuggestionsRequest,
  FromSuggestionsResponse,
  PurchaseOrderHistoryResponse,
  PurchaseOrderLineResponse,
  PurchaseOrderResponse,
  ReceiveRequest,
  ReceiveResponse,
} from './dto';
import { canTransitionTo, prettyStatus } from './status';

interface OrderRow {
  id: number;
  po_number: string;
  supplier_id: number;
  supplier_name: string;
  status: PurchaseOrderStatus;
  expected_date: string | null;
  total_amount: string;
  notes: string | null;
  created_by_name: string;
  approved_by_name: string | null;
  created_at: Date;
}

interface LineRow {
  id: number;
  po_id: number;
  item_id: number;
  name_en: string;
  name_ms: string | null;
  unit: string;
  perishable: boolean;
  qty_ordered: string;
  qty_received: string;
  unit_price: string;
}

interface ResolvedLine {
  item: { id: number; name_en: string };
  supplierItem: { unit_price: string };
  quantity: Decimal;
}

@Injectable()
export class PurchaseOrderService {
  constructor(
    private readonly db: DbService,
    private readonly forecast: ForecastService,
    private readonly stock: StockService,
  ) {}

  async list(status: PurchaseOrderStatus | null): Promise<PurchaseOrderResponse[]> {
    let query = this.orderQuery(this.db.db).orderBy('po.id', 'desc');
    if (status !== null) {
      query = query.where('po.status', '=', status);
    }
    const orders = (await query.execute()) as OrderRow[];
    return this.attachLines(this.db.db, orders);
  }

  async get(id: number): Promise<PurchaseOrderResponse> {
    return this.detail(this.db.db, id);
  }

  /** R17 audit trail, oldest first. */
  async history(id: number): Promise<PurchaseOrderHistoryResponse[]> {
    const exists = await this.db.db
      .selectFrom('purchase_orders')
      .select('id')
      .where('id', '=', id)
      .executeTakeFirst();
    if (!exists) {
      throw new NotFoundError(`Purchase order not found: ${id}`);
    }

    const rows = await this.db.db
      .selectFrom('purchase_order_status_history as e')
      .leftJoin('users as u', 'u.id', 'e.actor_id')
      .select([
        'e.id',
        'e.from_status',
        'e.to_status',
        'u.name as actor_name',
        'e.note',
        'e.created_at',
      ])
      .where('e.po_id', '=', id)
      .orderBy('e.id', 'asc')
      .execute();

    return rows.map((row) => ({
      id: Number(row.id),
      fromStatus: row.from_status,
      toStatus: row.to_status,
      actorName: row.actor_name,
      note: row.note,
      createdAt: toIsoString(row.created_at),
    }));
  }

  async create(
    request: CreatePurchaseOrderRequest,
    user: AuthUser,
  ): Promise<PurchaseOrderResponse> {
    return this.db.db
      .transaction()
      .execute((trx) => this.createWithin(trx, request, user));
  }

  /** The create used by from-suggestions and the nightly draft, inside their transaction. */
  async createWithin(
    trx: Kysely<Database>,
    request: CreatePurchaseOrderRequest,
    user: AuthUser,
  ): Promise<PurchaseOrderResponse> {
    const supplier = await trx
      .selectFrom('suppliers')
      .selectAll()
      .where('id', '=', request.supplierId)
      .executeTakeFirst();
    if (!supplier) {
      throw new NotFoundError(`Supplier not found: ${request.supplierId}`);
    }
    if (!supplier.active) {
      throw new BusinessError(`Supplier is not active: ${supplier.name}`);
    }

    const resolved: ResolvedLine[] = [];
    const seen = new Set<number>();
    for (const line of request.lines) {
      if (seen.has(line.itemId)) {
        throw new BusinessError('Each item can appear only once in an order.');
      }
      seen.add(line.itemId);

      const item = await trx
        .selectFrom('items')
        .select(['id', 'name_en'])
        .where('id', '=', line.itemId)
        .executeTakeFirst();
      if (!item) {
        throw new NotFoundError(`Item not found: ${line.itemId}`);
      }

      const supplierItem = await trx
        .selectFrom('supplier_items')
        .select(['unit_price'])
        .where('supplier_id', '=', supplier.id)
        .where('item_id', '=', item.id)
        .executeTakeFirst();
      if (!supplierItem) {
        throw new BusinessError(
          `${item.name_en} is not supplied by ${supplier.name}`,
        );
      }

      resolved.push({
        item: { id: Number(item.id), name_en: item.name_en },
        supplierItem: { unit_price: supplierItem.unit_price },
        quantity: qty(line.quantity),
      });
    }

    const total = resolved
      .reduce(
        (sum, line) =>
          sum.plus(line.quantity.times(line.supplierItem.unit_price).toDecimalPlaces(2)),
        new Decimal(0),
      )
      .toDecimalPlaces(2);

    const inserted = await trx
      .insertInto('purchase_orders')
      .values({
        // Unique placeholder until the row has an id to build the real number from.
        po_number: `TMP-${randomUUID().replace(/-/g, '').slice(0, 12)}`,
        supplier_id: supplier.id,
        status: 'DRAFT',
        expected_date: request.expectedDate ?? null,
        total_amount: total.toFixed(2),
        notes: trimToNull(request.notes),
        created_by: user.id,
        approved_by: null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    const poId = Number(inserted.id);
    await trx
      .updateTable('purchase_orders')
      .set({ po_number: `PO-${klDate().slice(0, 4)}-${String(poId).padStart(4, '0')}` })
      .where('id', '=', poId)
      .execute();

    for (const line of resolved) {
      await trx
        .insertInto('po_items')
        .values({
          po_id: poId,
          item_id: line.item.id,
          qty_ordered: line.quantity.toFixed(3),
          qty_received: '0.000',
          // R16: snapshot the agreed price on the line.
          unit_price: line.supplierItem.unit_price,
        })
        .execute();
    }

    await trx
      .insertInto('purchase_order_status_history')
      .values({
        po_id: poId,
        from_status: null,
        to_status: 'DRAFT',
        actor_id: user.id,
        note: 'Order created',
      })
      .execute();

    return this.detail(trx, poId);
  }

  /** One order per supplier, quantities straight from the reorder suggestions (R14). */
  async createFromSuggestions(
    request: FromSuggestionsRequest,
    user: AuthUser,
  ): Promise<FromSuggestionsResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      const suggestions = await this.forecast.suggestions();
      const bySupplier = new Map<number, { itemId: number; quantity: number }[]>();
      const skipped: string[] = [];

      for (const itemId of new Set(request.itemIds)) {
        const suggestion = suggestions.find((row) => row.itemId === itemId);
        if (suggestion === undefined) {
          skipped.push(`Item ${itemId} needs no order`);
          continue;
        }
        if (suggestion.supplierId === null) {
          skipped.push(`${suggestion.nameEn} has no supplier`);
          continue;
        }
        const lines = bySupplier.get(suggestion.supplierId) ?? [];
        lines.push({ itemId: suggestion.itemId, quantity: suggestion.suggestedQuantity });
        bySupplier.set(suggestion.supplierId, lines);
      }

      const orders: PurchaseOrderResponse[] = [];
      for (const [supplierId, lines] of bySupplier) {
        orders.push(
          await this.createWithin(
            trx,
            {
              supplierId,
              expectedDate: null,
              notes: 'From reorder suggestions',
              lines,
            },
            user,
          ),
        );
      }
      return { orders, skippedItems: skipped };
    });
  }

  /** R17: under the threshold the order approves itself, otherwise it waits for the owner. */
  async submit(id: number, user: AuthUser): Promise<PurchaseOrderResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      const settings = await trx
        .selectFrom('settings')
        .select('approval_threshold')
        .where('id', '=', 1)
        .executeTakeFirst();
      const threshold = new Decimal(settings?.approval_threshold ?? '500.00');

      const order = await this.lockOrder(trx, id);
      const next: PurchaseOrderStatus = new Decimal(order.total_amount).lte(threshold)
        ? 'APPROVED'
        : 'PENDING_APPROVAL';
      await this.transition(trx, order, next, user.id);
      return this.detail(trx, id);
    });
  }

  async approve(id: number, user: AuthUser): Promise<PurchaseOrderResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      const order = await this.lockOrder(trx, id);
      await this.transition(trx, order, 'APPROVED', user.id);
      await trx
        .updateTable('purchase_orders')
        .set({ approved_by: user.id, updated_at: new Date() })
        .where('id', '=', id)
        .execute();
      return this.detail(trx, id);
    });
  }

  async reject(id: number, user: AuthUser): Promise<PurchaseOrderResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      const order = await this.lockOrder(trx, id);
      await this.transition(trx, order, 'CANCELLED', user.id);
      return this.detail(trx, id);
    });
  }

  async send(id: number, user: AuthUser): Promise<PurchaseOrderResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      const order = await this.lockOrder(trx, id);
      await this.transition(trx, order, 'SENT', user.id);
      return this.detail(trx, id);
    });
  }

  async cancel(id: number, user: AuthUser): Promise<PurchaseOrderResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      const order = await this.lockOrder(trx, id);
      await this.transition(trx, order, 'CANCELLED', user.id);
      return this.detail(trx, id);
    });
  }

  /**
   * R18: deliveries go through StockService, so stock still only moves through
   * movements. Lines are received in item id order (R9 lock order).
   */
  async receive(
    id: number,
    request: ReceiveRequest,
    user: AuthUser,
  ): Promise<ReceiveResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      const order = await this.lockOrder(trx, id);
      if (order.status !== 'SENT' && order.status !== 'PARTIALLY_RECEIVED') {
        throw new ConflictError(
          `A ${prettyStatus(order.status)} order cannot be received`,
        );
      }

      const lines = await this.linesFor(trx, [id]);
      const byId = new Map(lines.map((line) => [Number(line.id), line]));
      const received = new Map<number, Decimal>(
        lines.map((line) => [Number(line.id), new Decimal(line.qty_received)]),
      );
      const warnings: string[] = [];

      const sorted = [...request.lines].sort(
        (a, b) => itemIdOf(byId, a.poItemId) - itemIdOf(byId, b.poItemId),
      );
      for (const line of sorted) {
        const poLine = byId.get(line.poItemId);
        if (!poLine) {
          throw new BusinessError('That line does not belong to this order.');
        }

        await this.stock.recordInTransaction(
          trx,
          {
            itemId: Number(poLine.item_id),
            type: 'IN',
            quantity: line.quantity,
            reasonCode: null,
            note: `Received on ${order.po_number}`,
            expiryDate: line.expiryDate ?? null,
          },
          user,
          Number(poLine.id),
        );

        const quantity = qty(line.quantity);
        const nextReceived = qty(
          (received.get(line.poItemId) ?? new Decimal(0)).plus(quantity),
        );
        received.set(line.poItemId, nextReceived);
        await trx
          .updateTable('po_items')
          .set({ qty_received: nextReceived.toFixed(3) })
          .where('id', '=', line.poItemId)
          .execute();

        if (nextReceived.gt(poLine.qty_ordered)) {
          warnings.push(`Received more than ordered for ${poLine.name_en}`);
        }
      }

      const complete = lines.every((line) =>
        (received.get(Number(line.id)) ?? new Decimal(line.qty_received)).gte(
          line.qty_ordered,
        ),
      );
      await this.transition(
        trx,
        order,
        complete ? 'RECEIVED' : 'PARTIALLY_RECEIVED',
        user.id,
      );

      return { order: await this.detail(trx, id), warnings };
    });
  }

  private orderQuery(db: Kysely<Database>) {
    return db
      .selectFrom('purchase_orders as po')
      .innerJoin('suppliers as s', 's.id', 'po.supplier_id')
      .innerJoin('users as cu', 'cu.id', 'po.created_by')
      .leftJoin('users as au', 'au.id', 'po.approved_by')
      .select([
        'po.id',
        'po.po_number',
        'po.supplier_id',
        's.name as supplier_name',
        'po.status',
        'po.expected_date',
        'po.total_amount',
        'po.notes',
        'cu.name as created_by_name',
        'au.name as approved_by_name',
        'po.created_at',
      ]);
  }

  private async detail(db: Kysely<Database>, id: number): Promise<PurchaseOrderResponse> {
    const order = (await this.orderQuery(db)
      .where('po.id', '=', id)
      .executeTakeFirst()) as OrderRow | undefined;
    if (!order) {
      throw new NotFoundError(`Purchase order not found: ${id}`);
    }
    const [response] = await this.attachLines(db, [order]);
    return response;
  }

  private async attachLines(
    db: Kysely<Database>,
    orders: OrderRow[],
  ): Promise<PurchaseOrderResponse[]> {
    if (orders.length === 0) {
      return [];
    }
    const lines = await this.linesFor(
      db,
      orders.map((order) => Number(order.id)),
    );
    const byOrder = new Map<number, PurchaseOrderLineResponse[]>();
    for (const line of lines) {
      const list = byOrder.get(Number(line.po_id)) ?? [];
      list.push({
        id: Number(line.id),
        itemId: Number(line.item_id),
        nameEn: line.name_en,
        nameMs: line.name_ms,
        unit: line.unit,
        perishable: line.perishable,
        qtyOrdered: toJsonNumber(line.qty_ordered),
        qtyReceived: toJsonNumber(line.qty_received),
        unitPrice: toJsonNumber(line.unit_price),
        lineTotal: toJsonNumber(
          new Decimal(line.qty_ordered).times(line.unit_price).toDecimalPlaces(2),
        ),
      });
      byOrder.set(Number(line.po_id), list);
    }

    return orders.map((order) => ({
      id: Number(order.id),
      poNumber: order.po_number,
      supplierId: Number(order.supplier_id),
      supplierName: order.supplier_name,
      status: order.status,
      expectedDate: order.expected_date,
      totalAmount: toJsonNumber(order.total_amount),
      notes: order.notes,
      createdByName: order.created_by_name,
      approvedByName: order.approved_by_name,
      createdAt: toIsoString(order.created_at),
      items: byOrder.get(Number(order.id)) ?? [],
    }));
  }

  private async linesFor(db: Kysely<Database>, poIds: number[]): Promise<LineRow[]> {
    const rows = await db
      .selectFrom('po_items as poi')
      .innerJoin('items as i', 'i.id', 'poi.item_id')
      .select([
        'poi.id',
        'poi.po_id',
        'poi.item_id',
        'i.name_en',
        'i.name_ms',
        'i.unit',
        'i.perishable',
        'poi.qty_ordered',
        'poi.qty_received',
        'poi.unit_price',
      ])
      .where('poi.po_id', 'in', poIds)
      .orderBy('poi.id', 'asc')
      .execute();
    return rows as LineRow[];
  }

  private async lockOrder(
    trx: Kysely<Database>,
    id: number,
  ): Promise<{ id: number; status: PurchaseOrderStatus; total_amount: string; po_number: string }> {
    const order = await trx
      .selectFrom('purchase_orders')
      .select(['id', 'status', 'total_amount', 'po_number'])
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!order) {
      throw new NotFoundError(`Purchase order not found: ${id}`);
    }
    return {
      id: Number(order.id),
      status: order.status,
      total_amount: order.total_amount,
      po_number: order.po_number,
    };
  }

  private async transition(
    trx: Kysely<Database>,
    order: { id: number; status: PurchaseOrderStatus },
    next: PurchaseOrderStatus,
    actorId: number,
  ): Promise<void> {
    const from = order.status;
    if (!canTransitionTo(from, next)) {
      throw new ConflictError(
        `Cannot change an order from ${prettyStatus(from)} to ${prettyStatus(next)}`,
      );
    }

    await trx
      .updateTable('purchase_orders')
      .set({ status: next, updated_at: new Date() })
      .where('id', '=', order.id)
      .execute();

    // R17: the trail is append-only; a correction is a new row, never an edit.
    await trx
      .insertInto('purchase_order_status_history')
      .values({
        po_id: order.id,
        from_status: from,
        to_status: next,
        actor_id: actorId,
        note: null,
      })
      .execute();
  }
}

function itemIdOf(byId: Map<number, LineRow>, poItemId: number): number {
  const line = byId.get(poItemId);
  return line ? Number(line.item_id) : 0;
}

function trimToNull(value: string | null | undefined): string | null {
  if (value == null || value.trim() === '') return null;
  return value.trim();
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}
