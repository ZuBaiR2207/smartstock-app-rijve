export interface ReorderSuggestionResponse {
  itemId: number;
  sku: string;
  nameEn: string;
  nameMs: string | null;
  unit: string;
  quantity: number;
  safetyStock: number;
  targetLevel: number | null;
  averageDailyUsage: number;
  reorderPoint: number;
  usageDays: number;
  enoughData: boolean;
  suggestedQuantity: number;
  supplierId: number | null;
  supplierName: string | null;
  unitPrice: number | null;
  leadTimeDays: number | null;
  packSize: number | null;
  onOrder: number;
  hasSupplier: boolean;
}

export interface ReorderOverviewResponse {
  itemId: number;
  averageDailyUsage: number;
  reorderPoint: number;
  onOrder: number;
  suggestedQuantity: number;
  enoughData: boolean;
  nextExpiry: string | null;
  expiringSoon: boolean;
}

export interface ForecastEvaluationResponse {
  itemId: number;
  itemName: string;
  method: string;
  mae: number | null;
  mape: number | null;
  periodFrom: string;
  periodTo: string;
}
