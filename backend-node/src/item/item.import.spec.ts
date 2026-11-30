import { ConflictError } from '../common/errors';
import { ItemService } from './item.service';

const HEADER =
  'sku,name_en,name_ms,unit,category,perishable,safety_stock,target_level,review_days';

function fakeDb() {
  const inserted: Record<string, unknown>[] = [];
  const db = {
    // Bulk lookups: SKUs and categories, loaded once per import.
    selectFrom: (table: string) => ({
      select: () => ({
        execute: async () =>
          table === 'categories'
            ? [{ id: 7n, name: 'Dry Goods' }, { id: 8n, name: 'Sauces' }]
            : [{ sku: 'OTHER-1' }],
      }),
    }),
    transaction: () => ({
      execute: async (callback: (trx: unknown) => Promise<void>) =>
        callback({
          insertInto: () => ({
            values: (values: Record<string, unknown> | Record<string, unknown>[]) => ({
              execute: async () => {
                const rows = Array.isArray(values) ? values : [values];
                inserted.push(...rows);
              },
            }),
          }),
        }),
    }),
  };
  return { service: new ItemService({ db } as never), inserted };
}

describe('ItemService.importCsv', () => {
  it('imports valid rows and reports bad rows by line number', async () => {
    const { service, inserted } = fakeDb();
    const csv = [
      HEADER,
      'RICE-01,Rice,Beras,kg,,false,5,,7',
      'RICE-02,Rice 2,,kg,,false,-1,,7',
    ].join('\n');

    const result = await service.importCsv(Buffer.from(csv));

    expect(result.imported).toBe(1);
    expect(result.errors).toEqual([
      { line: 3, message: 'safety_stock cannot be negative' },
    ]);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      sku: 'RICE-01',
      name_en: 'Rice',
      name_ms: 'Beras',
      unit: 'kg',
      category_id: null,
      quantity: '0',
      safety_stock: '5',
      target_level: null,
      review_days: 7,
      active: true,
    });
  });

  it('rejects the whole file when the header is wrong', async () => {
    const { service } = fakeDb();
    const csv = ['sku,name,unit', 'RICE-01,Rice,kg'].join('\n');

    await expect(service.importCsv(Buffer.from(csv))).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('reports a SKU repeated in the same file', async () => {
    const { service } = fakeDb();
    const csv = [
      HEADER,
      'RICE-01,Rice,,kg,,false,0,,7',
      'RICE-01,Rice again,,kg,,false,0,,7',
    ].join('\n');

    const result = await service.importCsv(Buffer.from(csv));

    expect(result.imported).toBe(1);
    expect(result.errors).toEqual([
      { line: 3, message: 'SKU appears twice in the file: RICE-01' },
    ]);
  });

  it('handles quoted fields containing a comma', async () => {
    const { service, inserted } = fakeDb();
    const csv = [HEADER, 'RICE-01,"Rice, long grain",,kg,,false,0,,7'].join('\n');

    const result = await service.importCsv(Buffer.from(csv));

    expect(result.errors).toEqual([]);
    expect(inserted[0]).toMatchObject({ name_en: 'Rice, long grain' });
  });

  it('skips blank lines without shifting line numbers', async () => {
    const { service } = fakeDb();
    const csv = [
      HEADER,
      '',
      'RICE-01,Rice,,kg,,false,0,,7',
      'RICE-02,Rice 2,,kg,,false,abc,,7',
    ].join('\n');

    const result = await service.importCsv(Buffer.from(csv));

    expect(result.imported).toBe(1);
    expect(result.errors).toEqual([
      { line: 4, message: 'safety_stock must be a number' },
    ]);
  });
});
