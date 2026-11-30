import type { PurchaseOrderStatus } from '../db/database';

/**
 * R17: only these moves are legal; everything else is a 409. Copied from the
 * Java enum so the two implementations cannot drift.
 */
const ALLOWED: Record<PurchaseOrderStatus, readonly PurchaseOrderStatus[]> = {
  DRAFT: ['PENDING_APPROVAL', 'APPROVED', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'CANCELLED'],
  APPROVED: ['SENT', 'CANCELLED'],
  SENT: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
  PARTIALLY_RECEIVED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
  RECEIVED: [],
  CANCELLED: [],
};

export const PURCHASE_ORDER_STATUSES: readonly PurchaseOrderStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
];

export function canTransitionTo(
  from: PurchaseOrderStatus,
  to: PurchaseOrderStatus,
): boolean {
  return ALLOWED[from].includes(to);
}

/** "PARTIALLY_RECEIVED" -> "partially received", as the Java messages write it. */
export function prettyStatus(status: PurchaseOrderStatus): string {
  return status.replace(/_/g, ' ').toLowerCase();
}
