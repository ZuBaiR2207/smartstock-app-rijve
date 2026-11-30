import { Injectable } from '@nestjs/common';
import type { Selectable, Transaction } from 'kysely';
import type { AuthUser } from '../auth/password';
import { BusinessError, ConflictError, NotFoundError } from '../common/errors';
import { Decimal, qty, toJsonNumber } from '../common/decimal';
import type {
  Database,
  ItemsTable,
  StockMovementType,
  StockMovementsTable,
} from '../db/database';
import { DbService } from '../db/db.service';
import type {
  CreateStockMovementRequest,
  StockCountRequest,
  StockMovementResponse,
} from './dto';

/** DESIGN.md section 7: the waste reason choices the report groups by. */
export const WASTE_REASONS = new Set([
  'SPOILED',
  'EXPIRED',
  'PREP_LOSS',
  'DROPPED',
  'OTHER',
]);

@Injectable()
export class StockService {
  constructor(private readonly db: DbService) {}

  /**
   * R2: the only way an item's quantity changes. The item row is locked for the
   * duration of the transaction (R9), so concurrent entries see each other's
   * result instead of overwriting it.
   */
  async record(
    request: CreateStockMovementRequest,
    user: AuthUser,
  ): Promise<StockMovementResponse> {
    return this.recordWithOrderLine(request, user, null);
  }

  /** Same rules, plus the purchase order line the goods arrived against. */
  async recordWithOrderLine(
    request: CreateStockMovementRequest,
    user: AuthUser,
    poItemId: number | null,
  ): Promise<StockMovementResponse> {
    return this.db.db
      .transaction()
      .execute((trx) => this.recordInTransaction(trx, request, user, poItemId));
  }

  /**
   * The same write inside a caller's transaction, so receiving a purchase order
   * updates the lines, the stock and the movements atomically.
   */
  async recordInTransaction(
    trx: Transaction<Database>,
    request: CreateStockMovementRequest,
    user: AuthUser,
    poItemId: number | null,
  ): Promise<StockMovementResponse> {
    if (request.type !== 'IN' && poItemId !== null) {
      throw new BusinessError('Only received stock can be linked to an order.');
    }
    if (request.type === 'ADJUST') {
      throw new BusinessError('Stock counts are recorded from the stock count screen.');
    }

    const item = await this.lockItem(trx, request.itemId);
    if (!item.active) {
      throw new ConflictError(`This item is no longer active: ${item.name_en}`);
    }

    const quantity = qty(request.quantity);
    const reasonCode = normalizeCode(request.reasonCode);
    this.validate(request, item, reasonCode);

    const current = new Decimal(item.quantity);
    const delta = request.type === 'IN' ? quantity : quantity.neg();
    const after = qty(current.plus(delta));

    // R1: the table has a CHECK for this too, but the message should say
    // what is left.
    if (after.isNegative()) {
      throw new ConflictError(`Only ${plain(item.quantity)} ${item.unit} left`);
    }

    await trx
      .updateTable('items')
      .set({ quantity: after.toString() })
      .where('id', '=', request.itemId)
      .execute();

    const movement = await trx
      .insertInto('stock_movements')
      .values({
        item_id: request.itemId,
        type: request.type,
        quantity: delta.toString(),
        quantity_after: after.toString(),
        reason_code: reasonCode,
        note: trimToNull(request.note),
        expiry_date: request.type === 'IN' ? (request.expiryDate ?? null) : null,
        po_item_id: poItemId,
        user_id: user.id,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.toResponse(movement, item, user.name);
  }

  async history(
    itemId: number | null,
    type: StockMovementType | null,
    userId: number | null,
    limit: number,
  ): Promise<StockMovementResponse[]> {
    let query = this.db.db
      .selectFrom('stock_movements as m')
      .innerJoin('items as i', 'i.id', 'm.item_id')
      .innerJoin('users as u', 'u.id', 'm.user_id')
      .select([
        'm.id',
        'm.item_id',
        'i.name_en as item_name_en',
        'i.name_ms as item_name_ms',
        'i.unit as unit',
        'm.type',
        'm.quantity',
        'm.quantity_after',
        'm.reason_code',
        'm.note',
        'm.expiry_date',
        'm.user_id',
        'u.name as user_name',
        'm.created_at',
      ])
      .orderBy('m.id', 'desc')
      .limit(limit);

    if (itemId !== null) {
      query = query.where('m.item_id', '=', itemId);
    }
    if (type !== null) {
      query = query.where('m.type', '=', type);
    }
    if (userId !== null) {
      query = query.where('m.user_id', '=', userId);
    }

    const rows = await query.execute();
    return rows.map((row) => {
      const quantityAfter = new Decimal(row.quantity_after);
      const quantity = new Decimal(row.quantity);
      return {
        id: Number(row.id),
        itemId: Number(row.item_id),
        itemNameEn: row.item_name_en,
        itemNameMs: row.item_name_ms,
        unit: row.unit,
        type: row.type,
        quantity: toJsonNumber(quantity),
        quantityBefore: toJsonNumber(quantityAfter.minus(quantity)),
        quantityAfter: toJsonNumber(quantityAfter),
        reasonCode: row.reason_code,
        note: row.note,
        expiryDate: row.expiry_date,
        userId: Number(row.user_id),
        userName: row.user_name,
        createdAt: toIsoString(row.created_at),
      };
    });
  }

  /**
   * R5/R11: a manager's stock count corrects the quantity with an ADJUST
   * movement. The delta is derived from the counted quantity, never entered by
   * hand.
   */
  async recordCount(
    request: StockCountRequest,
    user: AuthUser,
  ): Promise<StockMovementResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      const item = await this.lockItem(trx, request.itemId);
      if (!item.active) {
        throw new ConflictError(`This item is no longer active: ${item.name_en}`);
      }

      const reasonCode = normalizeCode(request.reasonCode);
      if (reasonCode === null) {
        throw new BusinessError('A reason is required for a stock count.');
      }

      const counted = qty(request.countedQuantity);
      const current = new Decimal(item.quantity);
      const delta = counted.minus(current);
      if (delta.isZero()) {
        throw new BusinessError(
          'The counted quantity matches the system quantity, so there is nothing to adjust.',
        );
      }

      await trx
        .updateTable('items')
        .set({ quantity: counted.toString() })
        .where('id', '=', request.itemId)
        .execute();

      const movement = await trx
        .insertInto('stock_movements')
        .values({
          item_id: request.itemId,
          type: 'ADJUST',
          quantity: qty(delta).toString(),
          quantity_after: counted.toString(),
          reason_code: reasonCode,
          note: trimToNull(request.note),
          expiry_date: null,
          po_item_id: null,
          user_id: user.id,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return this.toResponse(movement, item, user.name);
    });
  }

  /** R9: SELECT ... FOR UPDATE, inside the caller's transaction. */
  private async lockItem(
    trx: Transaction<Database>,
    itemId: number,
  ): Promise<Selectable<ItemsTable>> {
    const item = await trx
      .selectFrom('items')
      .selectAll()
      .where('id', '=', itemId)
      .forUpdate()
      .executeTakeFirst();
    if (!item) {
      throw new NotFoundError(`Item not found: ${itemId}`);
    }
    return item;
  }

  private validate(
    request: CreateStockMovementRequest,
    item: Selectable<ItemsTable>,
    reasonCode: string | null,
  ): void {
    // R5/R11: waste must say why it happened.
    if (request.type === 'WASTE') {
      if (reasonCode === null) {
        throw new BusinessError('A reason is required for waste.');
      }
      if (!WASTE_REASONS.has(reasonCode)) {
        throw new BusinessError(`Unknown waste reason: ${reasonCode}`);
      }
    }

    // R12: perishables need an expiry date when received.
    if (request.type === 'IN' && item.perishable && request.expiryDate == null) {
      throw new BusinessError(`An expiry date is required for ${item.name_en}`);
    }
  }

  private toResponse(
    movement: Selectable<StockMovementsTable>,
    item: Selectable<ItemsTable>,
    userName: string,
  ): StockMovementResponse {
    const quantityAfter = new Decimal(movement.quantity_after);
    const quantity = new Decimal(movement.quantity);
    return {
      id: Number(movement.id),
      itemId: Number(item.id),
      itemNameEn: item.name_en,
      itemNameMs: item.name_ms,
      unit: item.unit,
      type: movement.type,
      quantity: toJsonNumber(quantity),
      quantityBefore: toJsonNumber(quantityAfter.minus(quantity)),
      quantityAfter: toJsonNumber(quantityAfter),
      reasonCode: movement.reason_code,
      note: movement.note,
      expiryDate: movement.expiry_date,
      userId: Number(movement.user_id),
      userName,
      createdAt: toIsoString(movement.created_at),
    };
  }
}

function normalizeCode(value: string | null | undefined): string | null {
  if (value == null || value.trim() === '') return null;
  return value.trim().toUpperCase();
}

function trimToNull(value: string | null | undefined): string | null {
  if (value == null || value.trim() === '') return null;
  return value.trim();
}

/** BigDecimal.stripTrailingZeros().toPlainString() */
function plain(value: string | Decimal): string {
  return new Decimal(value).toFixed();
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}
