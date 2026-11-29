import { blankToNull } from './supplier.service';
import {
  toSupplierItemResponse,
  toSupplierResponse,
  type SupplierItemJoinedRow,
} from './supplier.mapper';

describe('toSupplierResponse', () => {
  it('keeps nulls for absent optional values', () => {
    expect(
      toSupplierResponse({
        id: 1,
        name: 'Fresh Co',
        phone: null,
        email: null,
        address: null,
        active: true,
      }),
    ).toEqual({
      id: 1,
      name: 'Fresh Co',
      phone: null,
      email: null,
      address: null,
      active: true,
    });
  });
});

describe('toSupplierItemResponse', () => {
  it('converts NUMERIC strings only at the JSON boundary', () => {
    const row: SupplierItemJoinedRow = {
      id: 1,
      supplier_id: 1,
      supplier_name: 'Fresh Co',
      item_id: 4,
      item_name_en: 'Tomato',
      unit: 'kg',
      unit_price: '3.50',
      lead_time_days: 2,
      pack_size: '1.000',
      min_order_qty: '0.000',
      preferred: true,
    };

    expect(toSupplierItemResponse(row)).toEqual({
      id: 1,
      supplierId: 1,
      supplierName: 'Fresh Co',
      itemId: 4,
      itemNameEn: 'Tomato',
      unit: 'kg',
      unitPrice: 3.5,
      leadTimeDays: 2,
      packSize: 1,
      minOrderQty: 0,
      preferred: true,
    });
  });

  it('preserves the half-up value stored in NUMERIC(12,2)', () => {
    const response = toSupplierItemResponse({
      id: 2,
      supplier_id: 3,
      supplier_name: 'Spice Ltd',
      item_id: 9,
      item_name_en: 'Chilli',
      unit: 'kg',
      unit_price: '2.35',
      lead_time_days: 0,
      pack_size: '0.500',
      min_order_qty: '2.250',
      preferred: false,
    });

    expect(response.unitPrice).toBe(2.35);
    expect(response.packSize).toBe(0.5);
    expect(response.minOrderQty).toBe(2.25);
    expect(response.preferred).toBe(false);
  });
});

describe('blankToNull', () => {
  it('trims a real value', () => {
    expect(blankToNull('  Fresh Co  ')).toBe('Fresh Co');
  });

  it('turns null, undefined and blank strings into null', () => {
    expect(blankToNull(null)).toBeNull();
    expect(blankToNull(undefined)).toBeNull();
    expect(blankToNull('')).toBeNull();
    expect(blankToNull('   ')).toBeNull();
  });
});
