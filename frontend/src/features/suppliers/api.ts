import { apiRequest } from '../../api/client';
import type {
  Supplier,
  SupplierItem,
  SupplierItemRequest,
  SupplierRequest,
} from '../../api/types';

export function fetchSuppliers(): Promise<Supplier[]> {
  return apiRequest<Supplier[]>('/suppliers');
}

export function createSupplier(payload: SupplierRequest): Promise<Supplier> {
  return apiRequest<Supplier>('/suppliers', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateSupplier(id: number, payload: SupplierRequest): Promise<Supplier> {
  return apiRequest<Supplier>(`/suppliers/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deactivateSupplier(id: number): Promise<void> {
  return apiRequest<void>(`/suppliers/${id}`, { method: 'DELETE' });
}

export function fetchSupplierItems(): Promise<SupplierItem[]> {
  return apiRequest<SupplierItem[]>('/supplier-items');
}

export function createSupplierItem(payload: SupplierItemRequest): Promise<SupplierItem> {
  return apiRequest<SupplierItem>('/supplier-items', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSupplierItem(
  id: number,
  payload: SupplierItemRequest,
): Promise<SupplierItem> {
  return apiRequest<SupplierItem>(`/supplier-items/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
