import { DEFAULT_SETTINGS, toSettingsResponse } from './settings.mapper';

describe('toSettingsResponse', () => {
  it('converts the NUMERIC threshold to a JSON number', () => {
    expect(
      toSettingsResponse({
        id: 1,
        approval_threshold: '500.00',
        forecast_days: 7,
        default_safety_days: 2,
      }),
    ).toEqual({ approvalThreshold: 500, forecastDays: 7, defaultSafetyDays: 2 });
  });

  it('keeps a non-round threshold exact at the boundary', () => {
    expect(
      toSettingsResponse({
        id: 1,
        approval_threshold: '123.45',
        forecast_days: 14,
        default_safety_days: 3,
      }),
    ).toEqual({ approvalThreshold: 123.45, forecastDays: 14, defaultSafetyDays: 3 });
  });

  it('falls back to new Settings() defaults when the row is missing', () => {
    expect(toSettingsResponse(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({
      approvalThreshold: 500,
      forecastDays: 7,
      defaultSafetyDays: 2,
    });
  });
});
