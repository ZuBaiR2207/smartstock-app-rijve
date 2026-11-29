import { toJsonNumber } from '../common/decimal';
import type { SupplierItemResponse, SupplierResponse } from './dto';

export interface SupplierRow {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  active: boolean;
}

export interface SupplierItemJoinedRow {
  id: number;
  supplier_id: number;
  supplier_name: string;
  item_id: number;
  item_name_en: string;
  unit: string;
  unit_price: string;
  lead_time_days: number;
  pack_size: string;
  min_order_qty: string;
  preferred: boolean;
}

export function toSupplierResponse(row: SupplierRow): SupplierResponse {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    active: row.active,
  };
}

export function toSupplierItemResponse(row: SupplierItemJoinedRow): SupplierItemResponse {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    itemId: row.item_id,
    itemNameEn: row.item_name_en,
    unit: row.unit,
    // NUMERIC stays a string until this boundary, exactly like the other ports.
    unitPrice: toJsonNumber(row.unit_price),
    leadTimeDays: row.lead_time_days,
    packSize: toJsonNumber(row.pack_size),
    minOrderQty: toJsonNumber(row.min_order_qty),
    preferred: row.preferred,
  };
}
