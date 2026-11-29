import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ValidationFailedError } from '../common/errors';
import { validationExceptionFactory } from '../common/validation';
import { SupplierItemRequest, SupplierRequest } from './dto';

async function fieldsFor(dto: object): Promise<Record<string, string>> {
  const errors = await validate(dto);
  return (validationExceptionFactory(errors) as ValidationFailedError).fields;
}

const validItem = {
  supplierId: 1,
  itemId: 4,
  unitPrice: 3.5,
  leadTimeDays: 2,
  packSize: 1,
  minOrderQty: 0,
  preferred: true,
};

describe('SupplierRequest', () => {
  it('accepts a supplier with only a name', async () => {
    const dto = plainToInstance(SupplierRequest, {
      name: 'Fresh Co',
      phone: null,
      email: null,
      address: null,
    });
    await expect(fieldsFor(dto)).resolves.toEqual({});
  });

  it('rejects a blank name', async () => {
    const dto = plainToInstance(SupplierRequest, { name: ' ' });
    await expect(fieldsFor(dto)).resolves.toEqual({ name: 'must not be blank' });
  });

  it('rejects a name longer than 150 characters', async () => {
    const dto = plainToInstance(SupplierRequest, { name: 'x'.repeat(151) });
    await expect(fieldsFor(dto)).resolves.toEqual({
      name: 'size must be between 0 and 150',
    });
  });

  it('rejects a malformed email', async () => {
    const dto = plainToInstance(SupplierRequest, {
      name: 'Fresh Co',
      email: 'not-an-email',
    });
    await expect(fieldsFor(dto)).resolves.toEqual({
      email: 'must be a well-formed email address',
    });
  });

  it('accepts an empty optional email, like Hibernate @Email does', async () => {
    const dto = plainToInstance(SupplierRequest, { name: 'Fresh Co', email: '' });
    await expect(fieldsFor(dto)).resolves.toEqual({});
  });

  it('rejects a phone longer than 40 characters', async () => {
    const dto = plainToInstance(SupplierRequest, {
      name: 'Fresh Co',
      phone: '1'.repeat(41),
    });
    await expect(fieldsFor(dto)).resolves.toEqual({
      phone: 'size must be between 0 and 40',
    });
  });
});

describe('SupplierItemRequest', () => {
  it('accepts a valid row', async () => {
    const dto = plainToInstance(SupplierItemRequest, validItem);
    await expect(fieldsFor(dto)).resolves.toEqual({});
  });

  it('reports every required field as must not be null', async () => {
    const dto = plainToInstance(SupplierItemRequest, {});
    const fields = await fieldsFor(dto);
    for (const key of Object.keys(validItem)) {
      expect(fields[key]).toBe('must not be null');
    }
  });

  it('rejects more than two decimal places on unit price', async () => {
    const dto = plainToInstance(SupplierItemRequest, { ...validItem, unitPrice: 3.555 });
    await expect(fieldsFor(dto)).resolves.toEqual({
      unitPrice: 'numeric value out of bounds (<10 digits>.<2 digits> expected)',
    });
  });

  it('rejects a negative unit price with the explicit message', async () => {
    const dto = plainToInstance(SupplierItemRequest, { ...validItem, unitPrice: -1 });
    await expect(fieldsFor(dto)).resolves.toEqual({
      unitPrice: 'Price cannot be negative',
    });
  });

  it('rejects more than ten integer digits on unit price', async () => {
    const dto = plainToInstance(SupplierItemRequest, {
      ...validItem,
      unitPrice: 12_345_678_901,
    });
    await expect(fieldsFor(dto)).resolves.toEqual({
      unitPrice: 'numeric value out of bounds (<10 digits>.<2 digits> expected)',
    });
  });

  it('rejects a zero pack size', async () => {
    const dto = plainToInstance(SupplierItemRequest, { ...validItem, packSize: 0 });
    await expect(fieldsFor(dto)).resolves.toEqual({
      packSize: 'Pack size must be greater than zero',
    });
  });

  it('rejects a pack size below 0.001', async () => {
    const dto = plainToInstance(SupplierItemRequest, { ...validItem, packSize: 0.0005 });
    await expect(fieldsFor(dto)).resolves.toEqual({
      packSize: 'Pack size must be greater than zero',
    });
  });

  it('rejects more than nine integer digits on pack size', async () => {
    const dto = plainToInstance(SupplierItemRequest, {
      ...validItem,
      packSize: 1_234_567_890,
    });
    await expect(fieldsFor(dto)).resolves.toEqual({
      packSize: 'numeric value out of bounds (<9 digits>.<3 digits> expected)',
    });
  });

  it('rejects a negative lead time', async () => {
    const dto = plainToInstance(SupplierItemRequest, { ...validItem, leadTimeDays: -1 });
    await expect(fieldsFor(dto)).resolves.toEqual({
      leadTimeDays: 'Lead time cannot be negative',
    });
  });

  it('rejects a negative minimum order quantity', async () => {
    const dto = plainToInstance(SupplierItemRequest, { ...validItem, minOrderQty: -0.5 });
    await expect(fieldsFor(dto)).resolves.toEqual({
      minOrderQty: 'Minimum order cannot be negative',
    });
  });

  it('accepts preferred = false', async () => {
    const dto = plainToInstance(SupplierItemRequest, { ...validItem, preferred: false });
    await expect(fieldsFor(dto)).resolves.toEqual({});
  });
});
