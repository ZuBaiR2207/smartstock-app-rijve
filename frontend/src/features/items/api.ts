import { apiRequest } from '../../api/client';
import type {
  Category,
  Item,
  ItemImportResult,
  ItemPage,
  ItemRequest,
} from '../../api/types';

const PAGE_SIZE = 100;

export function fetchItems(query: string, size = PAGE_SIZE): Promise<ItemPage> {
  const params = new URLSearchParams({ size: String(size) });
  if (query) params.set('q', query);
  return apiRequest<ItemPage>(`/items?${params.toString()}`);
}

export function fetchItem(id: number): Promise<Item> {
  return apiRequest<Item>(`/items/${id}`);
}

export function createItem(payload: ItemRequest): Promise<Item> {
  return apiRequest<Item>('/items', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateItem(id: number, payload: ItemRequest): Promise<Item> {
  return apiRequest<Item>(`/items/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
}

export function fetchCategories(): Promise<Category[]> {
  return apiRequest<Category[]>('/categories');
}

export function importItemsCsv(file: File): Promise<ItemImportResult> {
  const body = new FormData();
  body.append('file', file);
  return apiRequest<ItemImportResult>('/items/import', { method: 'POST', body });
}
