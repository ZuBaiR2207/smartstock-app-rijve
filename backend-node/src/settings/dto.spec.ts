import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ValidationFailedError } from '../common/errors';
import { validationExceptionFactory } from '../common/validation';
import { UpdateSettingsRequest } from './dto';

async function fieldsFor(dto: object): Promise<Record<string, string>> {
  const errors = await validate(dto);
  return (validationExceptionFactory(errors) as ValidationFailedError).fields;
}

const validSettings = {
  approvalThreshold: 500,
  forecastDays: 7,
  defaultSafetyDays: 2,
};

describe('UpdateSettingsRequest', () => {
  it('accepts the documented defaults', async () => {
    const dto = plainToInstance(UpdateSettingsRequest, validSettings);
    await expect(fieldsFor(dto)).resolves.toEqual({});
  });

  it('rejects more than two decimal places on the threshold', async () => {
    const dto = plainToInstance(UpdateSettingsRequest, {
      ...validSettings,
      approvalThreshold: 500.001,
    });
    await expect(fieldsFor(dto)).resolves.toEqual({
      approvalThreshold: 'numeric value out of bounds (<10 digits>.<2 digits> expected)',
    });
  });

  it('rejects a negative threshold with the explicit message', async () => {
    const dto = plainToInstance(UpdateSettingsRequest, {
      ...validSettings,
      approvalThreshold: -0.01,
    });
    await expect(fieldsFor(dto)).resolves.toEqual({
      approvalThreshold: 'Threshold cannot be negative',
    });
  });

  it('requires at least one forecast day', async () => {
    const dto = plainToInstance(UpdateSettingsRequest, { ...validSettings, forecastDays: 0 });
    await expect(fieldsFor(dto)).resolves.toEqual({
      forecastDays: 'Forecast days must be at least 1',
    });
  });

  it('rejects negative safety days', async () => {
    const dto = plainToInstance(UpdateSettingsRequest, {
      ...validSettings,
      defaultSafetyDays: -1,
    });
    await expect(fieldsFor(dto)).resolves.toEqual({
      defaultSafetyDays: 'Safety days cannot be negative',
    });
  });

  it('reports every missing field as must not be null', async () => {
    const dto = plainToInstance(UpdateSettingsRequest, {});
    const fields = await fieldsFor(dto);
    for (const key of Object.keys(validSettings)) {
      expect(fields[key]).toBe('must not be null');
    }
  });
});
