import { apiRequest } from '../../api/client';
import type { Category } from '../../api/types';

export function fetchCategories(): Promise<Category[]> {
  return apiRequest<Category[]>('/categories');
}

export function createCategory(name: string): Promise<Category> {
  return apiRequest<Category>('/categories', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}
