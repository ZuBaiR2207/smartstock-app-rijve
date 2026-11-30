import { Injectable } from '@nestjs/common';
import type { Kysely, Transaction } from 'kysely';
import { Decimal, toJsonNumber } from '../common/decimal';
import { addDays, isoWeekday } from '../common/kl-time';
import type { Database } from '../db/database';
import { DbService } from '../db/db.service';
import type { ForecastEvaluationResponse } from './dto';

const HORIZON_DAYS = 14;
const MIN_HISTORY_DAYS = 14;

interface UsageRow {
  item_id: number;
  usage_date: string;
  usage_qty: string;
}

type Executor = Kysely<Database> | Transaction<Database>;

/**
 * Stretch analysis for the thesis: hold out the last 14 days of usage and score
 * three simple forecasters with MAE and MAPE, storing the result per item.
 */
@Injectable()
export class ForecastEvaluationService {
  constructor(private readonly db: DbService) {}

  /** One transaction, like the @Transactional Java method: delete + insert. */
  async evaluate(): Promise<ForecastEvaluationResponse[]> {
    return this.db.db.transaction().execute(async (trx) => {
      const items = await trx
        .selectFrom('items')
        .select(['id', 'name_en', 'active'])
        .execute();

      const results: ForecastEvaluationResponse[] = [];
      for (const item of items) {
        if (!item.active) continue;

        const rows = await trx
          .selectFrom('daily_usage')
          .select(['item_id', 'usage_date', 'usage_qty'])
          .where('item_id', '=', item.id)
          .orderBy('usage_date', 'asc')
          .execute();

        if (rows.length < MIN_HISTORY_DAYS + 1) continue;

        const usage = new Map<string, Decimal>();
        for (const row of rows) {
          usage.set(row.usage_date, new Decimal(row.usage_qty));
        }

        const holdout = rows.slice(Math.max(0, rows.length - HORIZON_DAYS));

        await trx
          .deleteFrom('forecast_evaluations')
          .where('item_id', '=', item.id)
          .execute();

        const scored = [
          this.score(item.id, item.name_en, 'SMA7', holdout, (day) =>
            this.average(usage, day, 7),
          ),
          this.score(item.id, item.name_en, 'SMA14', holdout, (day) =>
            this.average(usage, day, 14),
          ),
          this.score(item.id, item.name_en, 'SAME_WEEKDAY', holdout, (day) =>
            this.sameWeekdayAverage(rows, day),
          ),
        ];

        for (const result of scored) {
          await this.persist(trx, result);
          results.push(result);
        }
      }
      return results;
    });
  }

  async latest(): Promise<ForecastEvaluationResponse[]> {
    const items = await this.db.db
      .selectFrom('items')
      .select(['id', 'name_en'])
      .execute();
    const names = new Map<number, string>();
    for (const item of items) {
      names.set(Number(item.id), item.name_en);
    }

    const rows = await this.db.db
      .selectFrom('forecast_evaluations')
      .selectAll()
      .orderBy('id', 'desc')
      .limit(200)
      .execute();

    return rows.map((row) => ({
      itemId: Number(row.item_id),
      itemName: names.get(Number(row.item_id)) ?? `Item ${row.item_id}`,
      method: row.method,
      mae: row.mae === null ? null : toJsonNumber(row.mae),
      mape: row.mape === null ? null : toJsonNumber(row.mape),
      periodFrom: row.period_from,
      periodTo: row.period_to,
    }));
  }

  private score(
    itemId: number,
    itemName: string,
    method: string,
    holdout: UsageRow[],
    predict: (day: string) => Decimal,
  ): ForecastEvaluationResponse {
    let absoluteError = new Decimal(0);
    let percentageError = new Decimal(0);
    let percentageCount = 0;

    for (const row of holdout) {
      const predicted = predict(row.usage_date);
      const actual = new Decimal(row.usage_qty);
      const error = predicted.minus(actual).abs();
      absoluteError = absoluteError.plus(error);
      if (actual.gt(0)) {
        percentageError = percentageError.plus(
          error
            .div(actual)
            .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
            .times(100),
        );
        percentageCount++;
      }
    }

    const mae = absoluteError
      .div(holdout.length)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const mape =
      percentageCount === 0
        ? null
        : percentageError
            .div(percentageCount)
            .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

    return {
      itemId: Number(itemId),
      itemName,
      method,
      mae: toJsonNumber(mae),
      mape: mape === null ? null : toJsonNumber(mape),
      periodFrom: holdout[0].usage_date,
      periodTo: holdout[holdout.length - 1].usage_date,
    };
  }

  private average(
    usage: Map<string, Decimal>,
    day: string,
    window: number,
  ): Decimal {
    let total = new Decimal(0);
    for (let offset = 1; offset <= window; offset++) {
      total = total.plus(usage.get(addDays(day, -offset)) ?? 0);
    }
    return total.div(window).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  }

  private sameWeekdayAverage(rows: UsageRow[], day: string): Decimal {
    let total = new Decimal(0);
    let count = 0;
    for (const row of rows) {
      if (row.usage_date < day && isoWeekday(row.usage_date) === isoWeekday(day)) {
        total = total.plus(row.usage_qty);
        count++;
      }
    }
    if (count === 0) {
      return new Decimal(0).toDecimalPlaces(4);
    }
    return total.div(count).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  }

  private async persist(
    trx: Executor,
    result: ForecastEvaluationResponse,
  ): Promise<void> {
    await trx
      .insertInto('forecast_evaluations')
      .values({
        item_id: result.itemId,
        method: result.method,
        mae: result.mae === null ? null : new Decimal(result.mae).toFixed(4),
        mape: result.mape === null ? null : new Decimal(result.mape).toFixed(4),
        period_from: result.periodFrom,
        period_to: result.periodTo,
      })
      .execute();
  }
}
