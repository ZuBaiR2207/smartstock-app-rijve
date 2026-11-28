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

export interface Database {
  users: UsersTable;
}
