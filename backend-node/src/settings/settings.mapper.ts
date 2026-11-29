import { toJsonNumber } from '../common/decimal';
import type { SettingsResponse } from './dto';

export interface SettingsRow {
  id: number;
  approval_threshold: string;
  forecast_days: number;
  default_safety_days: number;
}

/**
 * SettingsService.current() falls back to `new Settings()`, whose field
 * initialisers are the defaults below. The row is normally seeded by V1, but a
 * missing row must still return the same JSON.
 */
export const DEFAULT_SETTINGS: SettingsResponse = {
  approvalThreshold: 500,
  forecastDays: 7,
  defaultSafetyDays: 2,
};

export function toSettingsResponse(row: SettingsRow | undefined): SettingsResponse {
  if (!row) {
    return { ...DEFAULT_SETTINGS };
  }
  return {
    approvalThreshold: toJsonNumber(row.approval_threshold),
    forecastDays: row.forecast_days,
    defaultSafetyDays: row.default_safety_days,
  };
}
