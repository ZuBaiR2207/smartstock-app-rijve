import { Injectable } from '@nestjs/common';
import { BusinessError } from '../common/errors';
import { addDays, klDate } from '../common/kl-time';
import type { AuthUser } from '../auth/password';
import type { PurchaseOrderStatus } from '../db/database';
import { DbService } from '../db/db.service';
import type { ReorderSuggestionResponse } from '../forecast/dto';
import { ForecastService } from '../forecast/forecast.service';
import type { AutoReorderResponse, PurchaseOrderResponse } from './dto';
import { PurchaseOrderService } from './purchase.service';

/** Statuses whose lines already cover an item, so it must not be ordered again (R15). */
const COVERING: PurchaseOrderStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'PARTIALLY_RECEIVED',
];

const NOTE = 'Drafted automatically from the reorder list';

/**
 * Turns the reorder list into DRAFT purchase orders without anyone asking, so the
 * manager starts the day with the orders already written and only has to review
 * and send them. Nothing is submitted or sent from here: R17 keeps a person in
 * the approval path.
 */
@Injectable()
export class AutoReorderService {
  constructor(
    private readonly db: DbService,
    private readonly forecast: ForecastService,
    private readonly purchase: PurchaseOrderService,
  ) {}

  async draftMissingOrders(): Promise<AutoReorderResponse> {
    return this.db.db.transaction().execute(async (trx) => {
      // A draft needs to say who wrote it; the owner stands in for "the system".
      const owner = await trx
        .selectFrom('users')
        .select(['id', 'name', 'email', 'role'])
        .where('role', '=', 'OWNER')
        .where('active', '=', true)
        .orderBy('id', 'asc')
        .limit(1)
        .executeTakeFirst();
      if (!owner) {
        throw new BusinessError(
          'Automatic ordering needs an active owner account to record who drafted the order.',
        );
      }

      const coveredRows = await trx
        .selectFrom('po_items as poi')
        .innerJoin('purchase_orders as po', 'po.id', 'poi.po_id')
        .select('poi.item_id')
        .distinct()
        .where('po.status', 'in', COVERING)
        .execute();
      const covered = new Set(coveredRows.map((row) => Number(row.item_id)));

      const suggestions = await this.forecast.suggestions();
      const bySupplier = new Map<number, ReorderSuggestionResponse[]>();
      const leadTime = new Map<number, number>();
      const skipped: string[] = [];

      for (const row of suggestions) {
        if (covered.has(row.itemId)) {
          skipped.push(`${row.nameEn} is already on an open order`);
          continue;
        }
        if (row.supplierId === null) {
          skipped.push(`${row.nameEn} has no supplier`);
          continue;
        }
        const lines = bySupplier.get(row.supplierId) ?? [];
        lines.push(row);
        bySupplier.set(row.supplierId, lines);
        leadTime.set(
          row.supplierId,
          Math.max(leadTime.get(row.supplierId) ?? 0, row.leadTimeDays ?? 1),
        );
      }

      const actor: AuthUser = {
        id: Number(owner.id),
        name: owner.name,
        email: owner.email,
        role: owner.role,
      };
      const today = klDate();
      const drafted: PurchaseOrderResponse[] = [];
      for (const [supplierId, rows] of bySupplier) {
        drafted.push(
          await this.purchase.createWithin(
            trx,
            {
              supplierId,
              expectedDate: addDays(today, leadTime.get(supplierId) ?? 1),
              notes: NOTE,
              lines: rows.map((row) => ({
                itemId: row.itemId,
                quantity: row.suggestedQuantity,
              })),
            },
            actor,
          ),
        );
      }

      return { drafted, skipped };
    });
  }
}
