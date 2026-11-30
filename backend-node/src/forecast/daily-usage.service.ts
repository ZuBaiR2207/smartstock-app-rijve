import { Injectable, Logger } from '@nestjs/common';
import { sql } from 'kysely';
import { Decimal } from '../common/decimal';
import {
  addDays,
  isoWeekday,
  klDate,
  klStartOfDay,
  klStartOfNextDay,
} from '../common/kl-time';
import { DbService } from '../db/db.service';

@Injectable()
export class DailyUsageService {
  private readonly logger = new Logger(DailyUsageService.name);

  constructor(private readonly db: DbService) {}

  /**
   * Asia/Kuala_Lumpur day boundary, not UTC: a 1am usage belongs to that day.
   * The unique (item_id, usage_date) row is upserted, so a re-run is safe.
   */
  async aggregate(date: string): Promise<void> {
    const from = klStartOfDay(date);
    const to = klStartOfNextDay(date);

    const totals = await this.db.db
      .selectFrom('stock_movements')
      .select([
        'item_id',
        sql<string>`sum(-quantity)`.as('usage_qty'),
      ])
      .where('type', '=', 'USAGE')
      .where('created_at', '>=', from)
      .where('created_at', '<', to)
      .groupBy('item_id')
      .execute();

    const weekday = isoWeekday(date);
    for (const total of totals) {
      const quantity = new Decimal(total.usage_qty)
        .toDecimalPlaces(3, Decimal.ROUND_HALF_UP)
        .toFixed(3);
      await this.db.db
        .insertInto('daily_usage')
        .values({
          item_id: Number(total.item_id),
          usage_date: date,
          usage_qty: quantity,
          weekday,
        })
        .onConflict((conflict) =>
          conflict
            .columns(['item_id', 'usage_date'])
            .doUpdateSet({ usage_qty: quantity, weekday }),
        )
        .execute();
    }

    this.logger.log(`Aggregated daily usage for ${date} (${totals.length} items)`);
  }

  async aggregateYesterday(): Promise<void> {
    await this.aggregate(addDays(klDate(), -1));
  }
}
