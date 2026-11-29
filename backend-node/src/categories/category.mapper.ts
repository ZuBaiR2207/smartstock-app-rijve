import type { CategoryResponse } from './dto';

export interface CategoryRow {
  id: number;
  name: string;
}

export function toCategoryResponse(row: CategoryRow): CategoryResponse {
  return { id: row.id, name: row.name };
}
