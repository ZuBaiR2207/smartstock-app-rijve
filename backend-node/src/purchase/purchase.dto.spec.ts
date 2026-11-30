import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ValidationFailedError } from '../common/errors';
import { validationExceptionFactory } from '../common/validation';
import {
  CreatePurchaseOrderRequest,
  FromSuggestionsRequest,
  ReceiveRequest,
} from './dto';

async function fieldsFor<T extends object>(type: new () => T, payload: object) {
  const dto = plainToInstance(type, payload);
  const errors = await validate(dto);
  return (validationExceptionFactory(errors) as ValidationFailedError).fields;
}

const validOrder = {
  supplierId: 1,
  expectedDate: '2026-12-01',
  notes: 'weekly order',
  lines: [{ itemId: 4, quantity: 10 }],
};

describe('CreatePurchaseOrderRequest', () => {
  it('accepts a normal order', async () => {
    await expect(fieldsFor(CreatePurchaseOrderRequest, validOrder)).resolves.toEqual({});
  });

  it('accepts a missing expected date and notes', async () => {
    await expect(
      fieldsFor(CreatePurchaseOrderRequest, {
        supplierId: 1,
        lines: [{ itemId: 4, quantity: 1 }],
      }),
    ).resolves.toEqual({});
  });

  it('requires at least one line with the Java message', async () => {
    await expect(
      fieldsFor(CreatePurchaseOrderRequest, { supplierId: 1, lines: [] }),
    ).resolves.toEqual({ lines: 'An order needs at least one line' });
  });

  it('requires a supplier', async () => {
    const fields = await fieldsFor(CreatePurchaseOrderRequest, {
      lines: [{ itemId: 4, quantity: 1 }],
    });
    expect(fields.supplierId).toBe('must not be null');
  });

  it('rejects a zero quantity on a nested line, indexed the Java way', async () => {
    await expect(
      fieldsFor(CreatePurchaseOrderRequest, {
        ...validOrder,
        lines: [{ itemId: 4, quantity: 0 }],
      }),
    ).resolves.toEqual({
      'lines[0].quantity': 'Quantity must be greater than zero',
    });
  });

  it('rejects more than three decimals on a line', async () => {
    await expect(
      fieldsFor(CreatePurchaseOrderRequest, {
        ...validOrder,
        lines: [{ itemId: 4, quantity: 1.2345 }],
      }),
    ).resolves.toEqual({
      'lines[0].quantity': 'numeric value out of bounds (<9 digits>.<3 digits> expected)',
    });
  });

  it('rejects a line without an item', async () => {
    const fields = await fieldsFor(CreatePurchaseOrderRequest, {
      ...validOrder,
      lines: [{ quantity: 1 }],
    });
    expect(fields['lines[0].itemId']).toBe('must not be null');
  });

  it('rejects a malformed expected date', async () => {
    const fields = await fieldsFor(CreatePurchaseOrderRequest, {
      ...validOrder,
      expectedDate: '01/12/2026',
    });
    expect(fields.expectedDate).toBe('must be a date in YYYY-MM-DD format');
  });

  it('rejects notes longer than 500 characters', async () => {
    const fields = await fieldsFor(CreatePurchaseOrderRequest, {
      ...validOrder,
      notes: 'x'.repeat(501),
    });
    expect(fields.notes).toBe('size must be between 0 and 500');
  });
});

describe('FromSuggestionsRequest', () => {
  it('accepts item ids', async () => {
    await expect(fieldsFor(FromSuggestionsRequest, { itemIds: [4, 5] })).resolves.toEqual({});
  });

  it('requires at least one item with the Java message', async () => {
    await expect(fieldsFor(FromSuggestionsRequest, { itemIds: [] })).resolves.toEqual({
      itemIds: 'Choose at least one item',
    });
  });
});

describe('ReceiveRequest', () => {
  it('accepts a line with an expiry date', async () => {
    await expect(
      fieldsFor(ReceiveRequest, {
        lines: [{ poItemId: 11, quantity: 2, expiryDate: '2026-12-31' }],
      }),
    ).resolves.toEqual({});
  });

  it('requires at least one line with the Java message', async () => {
    await expect(fieldsFor(ReceiveRequest, { lines: [] })).resolves.toEqual({
      lines: 'Choose at least one line to receive',
    });
  });

  it('rejects a zero quantity', async () => {
    await expect(
      fieldsFor(ReceiveRequest, { lines: [{ poItemId: 11, quantity: 0 }] }),
    ).resolves.toEqual({
      'lines[0].quantity': 'Quantity must be greater than zero',
    });
  });

  it('rejects a malformed expiry date', async () => {
    const fields = await fieldsFor(ReceiveRequest, {
      lines: [{ poItemId: 11, quantity: 1, expiryDate: '31/12/2026' }],
    });
    expect(fields['lines[0].expiryDate']).toBe('must be a date in YYYY-MM-DD format');
  });
});
