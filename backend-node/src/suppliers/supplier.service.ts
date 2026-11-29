import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { money, qty } from '../common/decimal';
import { ConflictError, NotFoundError } from '../common/errors';
import { DbService } from '../db/db.service';
import type {
  SupplierItemRequest,
  SupplierItemResponse,
  SupplierRequest,
  SupplierResponse,
} from './dto';
import { toSupplierItemResponse, toSupplierResponse } from './supplier.mapper';

/**
 * Port of SupplierService. List ordering, ignore-case duplicate checks and the
 * blank-to-null normalisation are all decided by the Java service, so they are
 * reproduced here rather than inferred from the DTOs.
 */
@Injectable()
export class SupplierService {
  constructor(private readonly db: DbService) {}

  async listAll(): Promise<SupplierResponse[]> {
    const rows = await this.db.db
      .selectFrom('suppliers')
      .select(['id', 'name', 'phone', 'email', 'address', 'active'])
      .where('active', '=', true)
      .orderBy('name', 'asc')
      .execute();
    return rows.map(toSupplierResponse);
  }

  async create(request: SupplierRequest): Promise<SupplierResponse> {
    const name = request.name.trim();
    const existing = await this.db.db
      .selectFrom('suppliers')
      .select('id')
      .where(sql<boolean>`lower(name) = lower(${name})`)
      .executeTakeFirst();
    if (existing) {
      // The Java message uses the untrimmed request value.
      throw new ConflictError(`Supplier already exists: ${request.name}`);
    }

    const row = await this.db.db
      .insertInto('suppliers')
      .values({
        name,
        phone: blankToNull(request.phone),
        email: blankToNull(request.email),
        address: blankToNull(request.address),
      })
      .returning(['id', 'name', 'phone', 'email', 'address', 'active'])
      .executeTakeFirstOrThrow();
    return toSupplierResponse(row);
  }

  /** The Java update does not re-check the name, so neither does this port. */
  async update(id: number, request: SupplierRequest): Promise<SupplierResponse> {
    await this.findSupplier(id);

    const row = await this.db.db
      .updateTable('suppliers')
      .set({
        name: request.name.trim(),
        phone: blankToNull(request.phone),
        email: blankToNull(request.email),
        address: blankToNull(request.address),
      })
      .where('id', '=', id)
      .returning(['id', 'name', 'phone', 'email', 'address', 'active'])
      .executeTakeFirstOrThrow();
    return toSupplierResponse(row);
  }

  async deactivate(id: number): Promise<void> {
    await this.findSupplier(id);
    await this.db.db
      .updateTable('suppliers')
      .set({ active: false })
      .where('id', '=', id)
      .execute();
  }

  async listSupplierItems(itemId?: number): Promise<SupplierItemResponse[]> {
    let query = this.db.db
      .selectFrom('supplier_items as si')
      .innerJoin('suppliers as s', 's.id', 'si.supplier_id')
      .innerJoin('items as i', 'i.id', 'si.item_id')
      .select([
        'si.id as id',
        'si.supplier_id as supplier_id',
        's.name as supplier_name',
        'si.item_id as item_id',
        'i.name_en as item_name_en',
        'i.unit as unit',
        'si.unit_price as unit_price',
        'si.lead_time_days as lead_time_days',
        'si.pack_size as pack_size',
        'si.min_order_qty as min_order_qty',
        'si.preferred as preferred',
      ])
      // SupplierItemRepository: order by preferred desc, unitPrice asc.
      .orderBy('si.preferred', 'desc')
      .orderBy('si.unit_price', 'asc');

    if (itemId !== undefined) {
      query = query.where('si.item_id', '=', itemId);
    }

    const rows = await query.execute();
    return rows.map(toSupplierItemResponse);
  }

  async createSupplierItem(request: SupplierItemRequest): Promise<SupplierItemResponse> {
    const duplicate = await this.db.db
      .selectFrom('supplier_items')
      .select('id')
      .where('supplier_id', '=', request.supplierId)
      .where('item_id', '=', request.itemId)
      .executeTakeFirst();
    if (duplicate) {
      throw new ConflictError('This item is already listed by that supplier');
    }

    const supplier = await this.findSupplier(request.supplierId);
    const item = await this.findItem(request.itemId);

    const row = await this.db.db
      .insertInto('supplier_items')
      .values({
        supplier_id: request.supplierId,
        item_id: request.itemId,
        unit_price: money(request.unitPrice).toFixed(2),
        lead_time_days: request.leadTimeDays,
        pack_size: qty(request.packSize).toFixed(3),
        min_order_qty: qty(request.minOrderQty).toFixed(3),
        preferred: request.preferred,
      })
      .returning([
        'id',
        'supplier_id',
        'item_id',
        'unit_price',
        'lead_time_days',
        'pack_size',
        'min_order_qty',
        'preferred',
      ])
      .executeTakeFirstOrThrow();

    return toSupplierItemResponse({
      ...row,
      supplier_name: supplier.name,
      item_name_en: item.name_en,
      unit: item.unit,
    });
  }

  /**
   * Like the Java method: find the row, then re-resolve supplier and item.
   * It deliberately does not repeat the duplicate-pair check on update.
   */
  async updateSupplierItem(id: number, request: SupplierItemRequest): Promise<SupplierItemResponse> {
    const existing = await this.db.db
      .selectFrom('supplier_items')
      .select('id')
      .where('id', '=', id)
      .executeTakeFirst();
    if (!existing) {
      throw new NotFoundError(`Supplier item not found: ${id}`);
    }

    const supplier = await this.findSupplier(request.supplierId);
    const item = await this.findItem(request.itemId);

    const row = await this.db.db
      .updateTable('supplier_items')
      .set({
        supplier_id: request.supplierId,
        item_id: request.itemId,
        unit_price: money(request.unitPrice).toFixed(2),
        lead_time_days: request.leadTimeDays,
        pack_size: qty(request.packSize).toFixed(3),
        min_order_qty: qty(request.minOrderQty).toFixed(3),
        preferred: request.preferred,
      })
      .where('id', '=', id)
      .returning([
        'id',
        'supplier_id',
        'item_id',
        'unit_price',
        'lead_time_days',
        'pack_size',
        'min_order_qty',
        'preferred',
      ])
      .executeTakeFirstOrThrow();

    return toSupplierItemResponse({
      ...row,
      supplier_name: supplier.name,
      item_name_en: item.name_en,
      unit: item.unit,
    });
  }

  private async findSupplier(id: number): Promise<{ id: number; name: string }> {
    const row = await this.db.db
      .selectFrom('suppliers')
      .select(['id', 'name'])
      .where('id', '=', id)
      .executeTakeFirst();
    if (!row) {
      throw new NotFoundError(`Supplier not found: ${id}`);
    }
    return row;
  }

  private async findItem(id: number): Promise<{ id: number; name_en: string; unit: string }> {
    const row = await this.db.db
      .selectFrom('items')
      .select(['id', 'name_en', 'unit'])
      .where('id', '=', id)
      .executeTakeFirst();
    if (!row) {
      throw new NotFoundError(`Item not found: ${id}`);
    }
    return row;
  }
}

/** Same normalisation as SupplierService.blankToNull. */
export function blankToNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.trim() === '') {
    return null;
  }
  return value.trim();
}
