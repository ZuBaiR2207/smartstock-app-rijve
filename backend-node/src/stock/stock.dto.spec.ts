import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ValidationFailedError } from '../common/errors';
import { validationExceptionFactory } from '../common/validation';
import { CreateStockMovementRequest, StockCountRequest } from './dto';

async function fieldsFor<T extends object>(type: new () => T, payload: object) {
  const dto = plainToInstance(type, payload);
  const errors = await validate(dto);
  return (validationExceptionFactory(errors) as ValidationFailedError).fields;
}

describe('CreateStockMovementRequest', () => {
  it('accepts a normal usage', async () => {
    await expect(
      fieldsFor(CreateStockMovementRequest, { itemId: 1, type: 'USAGE', quantity: 2.5 }),
    ).resolves.toEqual({});
  });

  it('rejects a quantity of zero with the Java message', async () => {
    await expect(
      fieldsFor(CreateStockMovementRequest, { itemId: 1, type: 'USAGE', quantity: 0 }),
    ).resolves.toEqual({ quantity: 'Quantity must be greater than zero' });
  });

  it('rejects more than three decimals', async () => {
    await expect(
      fieldsFor(CreateStockMovementRequest, { itemId: 1, type: 'USAGE', quantity: 1.2345 }),
    ).resolves.toEqual({
      quantity: 'numeric value out of bounds (<9 digits>.<3 digits> expected)',
    });
  });

  it('rejects an unknown type', async () => {
    const fields = await fieldsFor(CreateStockMovementRequest, {
      itemId: 1,
      type: 'COUNT',
      quantity: 1,
    });
    expect(fields.type).toBe('must be one of IN, USAGE, WASTE, ADJUST');
  });

  it('rejects a malformed expiry date', async () => {
    const fields = await fieldsFor(CreateStockMovementRequest, {
      itemId: 1,
      type: 'IN',
      quantity: 1,
      expiryDate: '31/12/2026',
    });
    expect(fields.expiryDate).toBe('must be a date in YYYY-MM-DD format');
  });
});

describe('StockCountRequest', () => {
  it('accepts a normal count', async () => {
    await expect(
      fieldsFor(StockCountRequest, {
        itemId: 1,
        countedQuantity: 12.5,
        reasonCode: 'STOCKTAKE',
      }),
    ).resolves.toEqual({});
  });

  it('rejects a negative counted quantity', async () => {
    await expect(
      fieldsFor(StockCountRequest, {
        itemId: 1,
        countedQuantity: -1,
        reasonCode: 'STOCKTAKE',
      }),
    ).resolves.toEqual({ countedQuantity: 'Counted quantity cannot be negative' });
  });

  it('requires a reason, like @NotBlank', async () => {
    await expect(
      fieldsFor(StockCountRequest, {
        itemId: 1,
        countedQuantity: 1,
        reasonCode: '   ',
      }),
    ).resolves.toEqual({ reasonCode: 'must not be blank' });
  });
});
