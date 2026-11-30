import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import type { Insertable, Selectable } from 'kysely';
import { ConflictError, NotFoundError } from '../common/errors';
import { Decimal, qty, toJsonNumber } from '../common/decimal';
import type { ItemsTable } from '../db/database';
import { DbService } from '../db/db.service';
import type {
  CreateItemRequest,
  ItemImportResponse,
  ItemImportRowError,
  ItemPageResponse,
  ItemResponse,
  UpdateItemRequest,
} from './dto';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const QUANTITY_SCALE = 3;

const EXPECTED_COLUMNS = [
  'sku', 'name_en', 'name_ms', 'unit', 'category', 'perishable',
  'safety_stock', 'target_level', 'review_days',
];
const EXPECTED_HEADER = EXPECTED_COLUMNS.join(',');

/** Row-level import failure, reported against its line rather than as a 400. */
class BusinessImportError extends Error {}

@Injectable()
export class ItemService {
  constructor(private readonly db: DbService) {}

  // ---------- items ----------

  async search(
    query: string | undefined,
    active: boolean,
    page: number,
    size: number,
  ): Promise<ItemPageResponse> {
    const safePage = Math.max(page, 0);
    const safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
    const term = query == null || query.trim() === ''
      ? null
      : `%${query.trim().toLowerCase()}%`;

    // The same predicate is used for the page and the count, so they cannot
    // drift apart.
    const filter = (qb: any) => {
      let next = qb.where('active', '=', active);
      if (term !== null) {
        next = next.where((eb: any) =>
          eb.or([
            eb(sql`lower(sku)`, 'like', term),
            eb(sql`lower(name_en)`, 'like', term),
            eb(sql`lower(name_ms)`, 'like', term),
          ]),
        );
      }
      return next;
    };

    const countRow = await filter(
      this.db.db.selectFrom('items').select(({ fn }) => fn.countAll<string>().as('count')),
    ).executeTakeFirstOrThrow();
    const totalElements = Number(countRow.count);

    const rows = await filter(this.db.db.selectFrom('items').selectAll())
      .orderBy('name_en', 'asc')
      .limit(safeSize)
      .offset(safePage * safeSize)
      .execute();

    const items = await Promise.all(
      rows.map((row: Selectable<ItemsTable>) => this.toResponse(row)),
    );
    const totalPages = safeSize > 0 ? Math.ceil(totalElements / safeSize) : 0;

    return { items, page: safePage, size: safeSize, totalElements, totalPages };
  }

  async get(id: number): Promise<ItemResponse> {
    return this.toResponse(await this.findItem(id));
  }

  async create(req: CreateItemRequest): Promise<ItemResponse> {
    const sku = this.normalizeSku(req.sku);
    const exists = await this.db.db
      .selectFrom('items')
      .select('id')
      .where('sku', '=', sku)
      .executeTakeFirst();
    if (exists) {
      throw new ConflictError(`An item with SKU ${sku} already exists`);
    }

    const categoryId = await this.resolveCategoryId(req.categoryId);
    const safetyStock = req.safetyStock == null ? qty(0) : qty(req.safetyStock);
    const targetLevel = req.targetLevel == null ? null : qty(req.targetLevel).toString();
    const reviewDays = req.reviewDays == null ? 7 : req.reviewDays;

    const result = await this.db.db
      .insertInto('items')
      .values({
        sku,
        name_en: req.nameEn.trim(),
        name_ms: this.blankToNull(req.nameMs),
        unit: req.unit.trim().toLowerCase(),
        category_id: categoryId,
        perishable: req.perishable === true,
        // R2: new items start empty; stock arrives through stock movements.
        quantity: qty(0).toString(),
        safety_stock: safetyStock.toString(),
        target_level: targetLevel,
        review_days: reviewDays,
        active: true,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.toResponse(result);
  }

  async update(id: number, req: UpdateItemRequest): Promise<ItemResponse> {
    await this.findItem(id);
    const sku = this.normalizeSku(req.sku);
    const conflict = await this.db.db
      .selectFrom('items')
      .select('id')
      .where('sku', '=', sku)
      .where('id', '!=', id)
      .executeTakeFirst();
    if (conflict) {
      throw new ConflictError(`An item with SKU ${sku} already exists`);
    }

    const categoryId = await this.resolveCategoryId(req.categoryId);
    const safetyStock = req.safetyStock == null ? qty(0) : qty(req.safetyStock);
    const targetLevel = req.targetLevel == null ? null : qty(req.targetLevel).toString();
    const reviewDays = req.reviewDays == null ? 7 : req.reviewDays;

    await this.db.db
      .updateTable('items')
      .set({
        sku,
        name_en: req.nameEn.trim(),
        name_ms: this.blankToNull(req.nameMs),
        unit: req.unit.trim().toLowerCase(),
        category_id: categoryId,
        perishable: req.perishable === true,
        safety_stock: safetyStock.toString(),
        target_level: targetLevel,
        review_days: reviewDays,
      })
      .where('id', '=', id)
      .execute();

    return this.toResponse(await this.findItem(id));
  }

  /** R20: soft delete. History (movements, PO lines) stays intact. */
  async deactivate(id: number): Promise<void> {
    await this.findItem(id);
    await this.db.db
      .updateTable('items')
      .set({ active: false })
      .where('id', '=', id)
      .execute();
  }

  // ---------- CSV import ----------

  /**
   * A bad header rejects the whole file (409); otherwise valid rows are saved
   * and each bad row is reported with its 1-based line number.
   *
   * The SKU and category lookups are loaded once for the whole file: on a
   * serverless host every query is a network round trip to a remote database,
   * and per-row lookups made a 60-row import time out.
   */
  async importCsv(buffer: Buffer): Promise<ItemImportResponse> {
    const lines = buffer.toString('utf8').split(/\r?\n/);

    const header = lines.length > 0 ? lines[0] : null;
    const normalizedHeader = (header ?? '')
      .replace(/^\uFEFF/, '')
      .trim()
      .toLowerCase()
      .replace(/ /g, '');
    if (normalizedHeader !== EXPECTED_HEADER) {
      throw new ConflictError(`The header must be: ${EXPECTED_COLUMNS.join(',')}`);
    }

    const errors: ItemImportRowError[] = [];
    const accepted: Insertable<ItemsTable>[] = [];
    const seenSkus = new Set<string>();

    // Existing SKUs, lower-cased name -> id for every category, loaded once.
    const existingSkuRows = await this.db.db
      .selectFrom('items')
      .select('sku')
      .execute();
    const existingSkus = new Set(existingSkuRows.map((row) => row.sku));
    const categoryRows = await this.db.db
      .selectFrom('categories')
      .select(['id', 'name'])
      .execute();
    const categoryByName = new Map(
      categoryRows.map((row) => [row.name.toLowerCase(), Number(row.id)]),
    );

    for (let index = 1; index < lines.length; index++) {
      const line = lines[index];
      const lineNumber = index + 1;
      if (line.trim() === '') continue;
      try {
        accepted.push(
          await this.itemFromCsv(this.splitCsv(line), seenSkus, existingSkus, categoryByName),
        );
      } catch (error) {
        errors.push({
          line: lineNumber,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (accepted.length > 0) {
      // Java's saveAll runs inside the service transaction: the accepted rows
      // commit together or not at all. One statement, not one per row.
      await this.db.db.transaction().execute(async (trx) => {
        await trx.insertInto('items').values(accepted).execute();
      });
    }

    return { imported: accepted.length, errors };
  }

  private async itemFromCsv(
    fields: string[],
    seenSkus: Set<string>,
    existingSkus: Set<string>,
    categoryByName: Map<string, number>,
  ): Promise<Insertable<ItemsTable>> {
    if (fields.length !== EXPECTED_COLUMNS.length) {
      throw new BusinessImportError(
        `Expected ${EXPECTED_COLUMNS.length} columns, found ${fields.length}`,
      );
    }

    const sku = this.normalizeSku(fields[0]);
    if (sku === '') throw new BusinessImportError('SKU is required');
    if (sku.length > 60) throw new BusinessImportError('SKU is longer than 60 characters');
    if (seenSkus.has(sku)) {
      throw new BusinessImportError(`SKU appears twice in the file: ${sku}`);
    }
    seenSkus.add(sku);
    if (existingSkus.has(sku)) {
      throw new BusinessImportError(`An item with SKU ${sku} already exists`);
    }

    const nameEn = fields[1].trim();
    if (nameEn === '') throw new BusinessImportError('name_en is required');
    if (nameEn.length > 200) {
      throw new BusinessImportError('name_en is longer than 200 characters');
    }

    const nameMs = fields[2].trim();
    if (nameMs.length > 200) {
      throw new BusinessImportError('name_ms is longer than 200 characters');
    }

    const unit = fields[3].trim().toLowerCase();
    if (unit === '') throw new BusinessImportError('unit is required');
    if (unit.length > 20) throw new BusinessImportError('unit is longer than 20 characters');

    const categoryName = fields[4].trim();
    let categoryId: number | null = null;
    if (categoryName !== '') {
      const category = categoryByName.get(categoryName.toLowerCase());
      if (category === undefined) {
        throw new BusinessImportError(`Unknown category: ${categoryName}`);
      }
      categoryId = category;
    }

    const perishable = this.parseBoolean(fields[5].trim());
    const safetyStock = this.parseQuantity(fields[6].trim(), 'safety_stock', true);
    const targetLevel = this.parseQuantity(fields[7].trim(), 'target_level', false);

    const reviewDaysRaw = fields[8].trim();
    let reviewDays = 7;
    if (reviewDaysRaw !== '') {
      reviewDays = Number.parseInt(reviewDaysRaw, 10);
      if (Number.isNaN(reviewDays)) {
        throw new BusinessImportError('review_days must be a number');
      }
    }
    if (reviewDays < 1) throw new BusinessImportError('review_days must be 1 or more');

    return {
      sku,
      name_en: nameEn,
      name_ms: nameMs === '' ? null : nameMs,
      unit,
      category_id: categoryId,
      perishable,
      quantity: qty(0).toString(),
      safety_stock: safetyStock ?? qty(0).toString(),
      target_level: targetLevel,
      review_days: reviewDays,
      active: true,
    };
  }

  private parseBoolean(value: string): boolean {
    const normalized = value.toLowerCase();
    if (normalized === '' || normalized === 'false' || normalized === 'no') return false;
    if (normalized === 'true' || normalized === 'yes') return true;
    throw new BusinessImportError('perishable must be true or false');
  }

  private parseQuantity(value: string, column: string, defaultValue: boolean): string | null {
    if (value === '') {
      return defaultValue ? qty(0).toString() : null;
    }
    let parsed: Decimal;
    try {
      parsed = new Decimal(value);
    } catch {
      throw new BusinessImportError(`${column} must be a number`);
    }
    if (parsed.isNegative()) throw new BusinessImportError(`${column} cannot be negative`);
    if (parsed.decimalPlaces() > QUANTITY_SCALE) {
      throw new BusinessImportError(`${column} allows at most 3 decimals`);
    }
    return parsed.toDecimalPlaces(QUANTITY_SCALE).toString();
  }

  /** Minimal CSV reader: handles quoted values and doubled quotes inside them. */
  private splitCsv(line: string): string[] {
    const fields: string[] = [];
    let current = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (i + 1 < line.length && line.charAt(i + 1) === '"') {
            current += '"';
            i++;
          } else {
            quoted = false;
          }
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ',') {
        fields.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    fields.push(current);
    return fields;
  }

  private normalizeSku(sku: string): string {
    return sku.trim().toUpperCase();
  }

  private blankToNull(value: string | null | undefined): string | null {
    if (value == null || value.trim() === '') return null;
    return value.trim();
  }

  private async resolveCategoryId(categoryId: number | null | undefined): Promise<number | null> {
    if (categoryId == null) return null;
    const category = await this.db.db
      .selectFrom('categories')
      .select('id')
      .where('id', '=', categoryId)
      .executeTakeFirst();
    if (!category) {
      throw new NotFoundError(`Category not found: ${categoryId}`);
    }
    return Number(category.id);
  }

  private async findItem(id: number): Promise<Selectable<ItemsTable>> {
    const row = await this.db.db
      .selectFrom('items')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    if (!row) {
      throw new NotFoundError(`Item not found: ${id}`);
    }
    return row;
  }

  private async toResponse(row: Selectable<ItemsTable>): Promise<ItemResponse> {
    let categoryName: string | null = null;
    if (row.category_id != null) {
      const category = await this.db.db
        .selectFrom('categories')
        .select('name')
        .where('id', '=', row.category_id)
        .executeTakeFirst();
      categoryName = category?.name ?? null;
    }
    return {
      id: Number(row.id),
      sku: row.sku,
      nameEn: row.name_en,
      nameMs: row.name_ms,
      unit: row.unit,
      categoryId: row.category_id != null ? Number(row.category_id) : null,
      categoryName,
      perishable: row.perishable === true,
      quantity: toJsonNumber(row.quantity),
      safetyStock: toJsonNumber(row.safety_stock),
      targetLevel: row.target_level == null ? null : toJsonNumber(row.target_level),
      reviewDays: Number(row.review_days),
      active: row.active === true,
    };
  }
}
