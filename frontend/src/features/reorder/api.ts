import { apiRequest } from '../../api/client';
import type { FromSuggestionsResult, ReorderOverview, ReorderSuggestion } from '../../api/types';

export function fetchSuggestions(): Promise<ReorderSuggestion[]> {
  return apiRequest<ReorderSuggestion[]>('/reorder');
}

export function fetchOverview(): Promise<ReorderOverview[]> {
  return apiRequest<ReorderOverview[]>('/reorder/overview');
}

export function createOrdersFromSuggestions(itemIds: number[]): Promise<FromSuggestionsResult> {
  return apiRequest<FromSuggestionsResult>('/purchase-orders/from-suggestions', {
    method: 'POST',
    body: JSON.stringify({ itemIds }),
  });
}
