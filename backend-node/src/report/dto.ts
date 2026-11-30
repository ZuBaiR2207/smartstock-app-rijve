export interface LowStockRow {
  itemId: number;
  sku: string;
  nameEn: string;
  unit: string;
  quantity: number;
  safetyStock: number;
}

export interface WasteReasonRow {
  reasonCode: string;
  quantity: number;
}

export interface ReportSummaryResponse {
  stockValue: number;
  wasteQtyThisMonth: number;
  wasteValueThisMonth: number;
  lowStockCount: number;
  pendingApprovalCount: number;
  openOrderCount: number;
  expiringSoonCount: number;
  lowStock: LowStockRow[];
  wasteByReason: WasteReasonRow[];
}

export interface WasteDailyRow {
  date: string;
  quantity: number;
  value: number;
}

export interface WasteReportResponse {
  from: string;
  to: string;
  totalQty: number;
  totalValue: number;
  byReason: WasteReasonRow[];
  byDay: WasteDailyRow[];
}

export interface ExpiringItemResponse {
  itemId: number;
  nameEn: string;
  nameMs: string | null;
  unit: string;
  quantity: number;
  expiryDate: string;
}
