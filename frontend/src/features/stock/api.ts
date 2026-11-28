import { apiRequest } from '../../api/client';
import type {
  StockCountRequest,
  StockMovementRequest,
  StockMovementResponse,
  StockMovementType,
} from '../../api/types';

export function recordMovement(payload: StockMovementRequest): Promise<StockMovementResponse> {
  return apiRequest<StockMovementResponse>('/stock-movements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function recordCount(payload: StockCountRequest): Promise<StockMovementResponse> {
  return apiRequest<StockMovementResponse>('/stock-counts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchHistory(params: {
  itemId?: number;
  type?: StockMovementType | 'ADJUST';
  mine?: boolean;
  limit?: number;
}): Promise<StockMovementResponse[]> {
  const search = new URLSearchParams();
  if (params.itemId != null) search.set('itemId', String(params.itemId));
  if (params.type) search.set('type', params.type);
  if (params.mine) search.set('mine', 'true');
  search.set('limit', String(params.limit ?? 100));
  return apiRequest<StockMovementResponse[]>(`/stock-movements?${search.toString()}`);
}
