import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ValidationFailedError } from '../common/errors';
import { validationExceptionFactory } from '../common/validation';
import { CreateItemRequest } from './dto';

async function fieldsFor(payload: object): Promise<Record<string, string>> {
  const dto = plainToInstance(CreateItemRequest, payload);
  const errors = await validate(dto);
  return (validationExceptionFactory(errors) as ValidationFailedError).fields;
}

const valid = {
  sku: 'RICE-01',
  nameEn: 'Rice',
  nameMs: 'Beras',
  unit: 'kg',
  categoryId: null,
  perishable: false,
  safetyStock: 5,
  targetLevel: null,
  reviewDays: 7,
};

describe('CreateItemRequest', () => {
  it('accepts a normal item', async () => {
    await expect(fieldsFor(valid)).resolves.toEqual({});
  });

  it('accepts omitted optional quantities and defaults', async () => {
    const { safetyStock, targetLevel, reviewDays, nameMs, categoryId, ...rest } = valid;
    await expect(fieldsFor(rest)).resolves.toEqual({});
  });

  it('rejects a whitespace-only sku', async () => {
    await expect(fieldsFor({ ...valid, sku: '   ' })).resolves.toEqual({
      sku: 'must not be blank',
    });
  });

  it('requires perishable, like @NotNull', async () => {
    const { perishable, ...rest } = valid;
    await expect(fieldsFor(rest)).resolves.toEqual({
      perishable: 'must not be null',
    });
  });

  it('rejects a negative safety stock', async () => {
    await expect(fieldsFor({ ...valid, safetyStock: -1 })).resolves.toEqual({
      safetyStock: 'Safety stock cannot be negative',
    });
  });

  it('rejects more than three decimals, like @Digits(9,3)', async () => {
    await expect(fieldsFor({ ...valid, safetyStock: 1.2345 })).resolves.toEqual({
      safetyStock: 'numeric value out of bounds (<9 digits>.<3 digits> expected)',
    });
  });

  it('rejects reviewDays below one', async () => {
    await expect(fieldsFor({ ...valid, reviewDays: 0 })).resolves.toEqual({
      reviewDays: 'Review days must be at least 1',
    });
  });

  it('rejects a nameMs longer than 200 characters', async () => {
    await expect(fieldsFor({ ...valid, nameMs: 'x'.repeat(201) })).resolves.toEqual({
      nameMs: 'size must be between 0 and 200',
    });
  });
});
