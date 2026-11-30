import type { Generated } from 'kysely';

export type Role = 'OWNER' | 'MANAGER' | 'STAFF';

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'SENT'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';

export type StockMovementType = 'IN' | 'USAGE' | 'WASTE' | 'ADJUST';

/**
 * Only the tables the ported modules need so far. Each phase adds its tables
 * here; every NUMERIC column stays a string because pg returns numeric as text
 * and money/quantities must never touch a JavaScript float.
 */
export interface UsersTable {
  id: Generated<number>;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  active: Generated<boolean>;
  failed_login_attempts: Generated<number>;
  locked_until: Date | null;
  created_at: Generated<Date>;
}

export interface CategoriesTable {
  id: Generated<number>;
  name: string;
}

export interface SuppliersTable {
  id: Generated<number>;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  active: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface ItemsTable {
  id: Generated<number>;
  sku: string;
  name_en: string;
  name_ms: string | null;
  unit: string;
  category_id: number | null;
  perishable: Generated<boolean>;
  quantity: string;
  safety_stock: string;
  target_level: string | null;
  review_days: Generated<number>;
  active: Generated<boolean>;
  created_at: Generated<Date>;
  version: Generated<number>;
}

export interface SupplierItemsTable {
  id: Generated<number>;
  supplier_id: number;
  item_id: number;
  unit_price: string;
  lead_time_days: Generated<number>;
  pack_size: Generated<string>;
  min_order_qty: Generated<string>;
  preferred: Generated<boolean>;
}

export interface SettingsTable {
  id: Generated<number>;
  approval_threshold: Generated<string>;
  forecast_days: Generated<number>;
  default_safety_days: Generated<number>;
}

export interface StockMovementsTable {
  id: Generated<number>;
  item_id: number;
  type: StockMovementType;
  /** Signed: positive for IN, negative for USAGE, WASTE and corrective ADJUST. */
  quantity: string;
  quantity_after: string;
  reason_code: string | null;
  note: string | null;
  expiry_date: string | null;
  po_item_id: number | null;
  user_id: number;
  created_at: Generated<Date>;
}

export interface DailyUsageTable {
  id: Generated<number>;
  item_id: number;
  usage_date: string;
  usage_qty: string;
  weekday: number;
}

export interface ForecastEvaluationsTable {
  id: Generated<number>;
  item_id: number;
  method: string;
  mae: string | null;
  mape: string | null;
  period_from: string;
  period_to: string;
  created_at: Generated<Date>;
}

export interface PurchaseOrdersTable {
  id: Generated<number>;
  po_number: string;
  supplier_id: number;
  status: PurchaseOrderStatus;
  expected_date: string | null;
  total_amount: string;
  notes: string | null;
  created_by: number;
  approved_by: number | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PoItemsTable {
  id: Generated<number>;
  po_id: number;
  item_id: number;
  qty_ordered: string;
  qty_received: string;
  unit_price: string;
}

export interface PurchaseOrderStatusHistoryTable {
  id: Generated<number>;
  po_id: number;
  from_status: PurchaseOrderStatus | null;
  to_status: PurchaseOrderStatus;
  actor_id: number | null;
  note: string | null;
  created_at: Generated<Date>;
}

export interface Database {
  users: UsersTable;
  categories: CategoriesTable;
  suppliers: SuppliersTable;
  items: ItemsTable;
  supplier_items: SupplierItemsTable;
  settings: SettingsTable;
  stock_movements: StockMovementsTable;
  daily_usage: DailyUsageTable;
  forecast_evaluations: ForecastEvaluationsTable;
  purchase_orders: PurchaseOrdersTable;
  po_items: PoItemsTable;
  purchase_order_status_history: PurchaseOrderStatusHistoryTable;
}
