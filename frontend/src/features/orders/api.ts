import { apiRequest } from '../../api/client';
import type {
  AutoDraftResult,
  PurchaseOrder,
  ReceiveLine,
  ReceiveResult,
} from '../../api/types';

export function fetchOrders(): Promise<PurchaseOrder[]> {
  return apiRequest<PurchaseOrder[]>('/purchase-orders');
}

/** Same run the nightly job does: drafts orders for everything below its reorder point. */
export function draftOrders(): Promise<AutoDraftResult> {
  return apiRequest<AutoDraftResult>('/purchase-orders/auto-draft', { method: 'POST' });
}

export function fetchOrder(id: number): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(`/purchase-orders/${id}`);
}

export function submitOrder(id: number): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(`/purchase-orders/${id}/submit`, { method: 'POST' });
}

export function approveOrder(id: number): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(`/purchase-orders/${id}/approve`, { method: 'POST' });
}

export function rejectOrder(id: number): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(`/purchase-orders/${id}/reject`, { method: 'POST' });
}

export function sendOrder(id: number): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(`/purchase-orders/${id}/send`, { method: 'POST' });
}

export function cancelOrder(id: number): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(`/purchase-orders/${id}/cancel`, { method: 'POST' });
}

export function receiveOrder(id: number, lines: ReceiveLine[]): Promise<ReceiveResult> {
  return apiRequest<ReceiveResult>(`/purchase-orders/${id}/receive`, {
    method: 'POST',
    body: JSON.stringify({ lines }),
  });
}
