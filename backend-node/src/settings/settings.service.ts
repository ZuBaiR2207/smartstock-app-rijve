import { Injectable } from '@nestjs/common';
import { money } from '../common/decimal';
import { DbService } from '../db/db.service';
import type { SettingsResponse, UpdateSettingsRequest } from './dto';
import { toSettingsResponse, type SettingsRow } from './settings.mapper';

/** The table holds exactly one row, id = 1 (V1 seeds it). */
const SETTINGS_ROW = 1;

@Injectable()
export class SettingsService {
  constructor(private readonly db: DbService) {}

  async get(): Promise<SettingsResponse> {
    return toSettingsResponse(await this.findRow());
  }

  async update(request: UpdateSettingsRequest): Promise<SettingsResponse> {
    const values = {
      approval_threshold: money(request.approvalThreshold).toFixed(2),
      forecast_days: request.forecastDays,
      default_safety_days: request.defaultSafetyDays,
    };

    const existing = await this.findRow();
    const row = existing
      ? await this.db.db
          .updateTable('settings')
          .set(values)
          .where('id', '=', SETTINGS_ROW)
          .returning([
            'id',
            'approval_threshold',
            'forecast_days',
            'default_safety_days',
          ])
          .executeTakeFirstOrThrow()
      : await this.db.db
          .insertInto('settings')
          .values({ id: SETTINGS_ROW, ...values })
          .returning([
            'id',
            'approval_threshold',
            'forecast_days',
            'default_safety_days',
          ])
          .executeTakeFirstOrThrow();

    return toSettingsResponse(row);
  }

  private async findRow(): Promise<SettingsRow | undefined> {
    return this.db.db
      .selectFrom('settings')
      .select(['id', 'approval_threshold', 'forecast_days', 'default_safety_days'])
      .where('id', '=', SETTINGS_ROW)
      .executeTakeFirst();
  }
}
