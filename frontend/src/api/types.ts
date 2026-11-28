export type Role = 'OWNER' | 'MANAGER' | 'STAFF';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface LoginResponse {
  token: string;
  expiresIn: number;
}

export interface UserAccount extends AuthUser {
  active: boolean;
  createdAt: string;
}

export interface Item {
  id: number;
  sku: string;
  nameEn: string;
  nameMs: string | null;
  unit: string;
  categoryId: number | null;
  categoryName: string | null;
  perishable: boolean;
  quantity: number;
  safetyStock: number;
  targetLevel: number | null;
  reviewDays: number;
  active: boolean;
}

export interface ItemRequest {
  sku: string;
  nameEn: string;
  nameMs: string | null;
  unit: string;
  categoryId: number | null;
  perishable: boolean;
  safetyStock: number;
  targetLevel: number | null;
  reviewDays: number;
}

export interface Category {
  id: number;
  name: string;
}

export type StockMovementType = 'USAGE' | 'WASTE' | 'IN';

export interface StockMovementRequest {
  itemId: number;
  type: StockMovementType;
  quantity: number;
  reasonCode: string | null;
  note: string | null;
  expiryDate: string | null;
}

export interface StockMovementResponse {
  id: number;
  itemId: number;
  itemNameEn: string;
  itemNameMs: string | null;
  unit: string;
  type: StockMovementType;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  reasonCode: string | null;
  note: string | null;
  expiryDate: string | null;
  userId: number;
  userName: string;
  createdAt: string;
}

export interface ItemPage {
  items: Item[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ApiErrorBody {
  status: number;
  error: string;
  message: string;
  path?: string;
  timestamp?: string;
  fields?: Record<string, string>;
}

export interface ReorderSuggestion {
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

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'SENT'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';

export interface PurchaseOrderLine {
  id: number;
  itemId: number;
  nameEn: string;
  nameMs: string | null;
  unit: string;
  perishable: boolean;
  qtyOrdered: number;
  qtyReceived: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: number;
  poNumber: string;
  supplierId: number;
  supplierName: string;
  status: PurchaseOrderStatus;
  expectedDate: string | null;
  totalAmount: number;
  notes: string | null;
  createdByName: string;
  approvedByName: string | null;
  createdAt: string;
  items: PurchaseOrderLine[];
}

export interface ReceiveLine {
  poItemId: number;
  quantity: number;
  expiryDate: string | null;
}

export interface ReceiveResult {
  order: PurchaseOrder;
  warnings: string[];
}

export interface FromSuggestionsResult {
  orders: PurchaseOrder[];
  skippedItems: string[];
}

export interface AutoDraftResult {
  drafted: PurchaseOrder[];
  skipped: string[];
}

export interface ReportSummary {
  stockValue: number;
  wasteQtyThisMonth: number;
  wasteValueThisMonth: number;
  lowStockCount: number;
  pendingApprovalCount: number;
  openOrderCount: number;
  expiringSoonCount: number;
  lowStock: Array<{
    itemId: number;
    sku: string;
    nameEn: string;
    unit: string;
    quantity: number;
    safetyStock: number;
  }>;
  wasteByReason: Array<{ reasonCode: string; quantity: number }>;
}

export interface Supplier {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  active: boolean;
}

export interface SupplierRequest {
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export interface SupplierItem {
  id: number;
  supplierId: number;
  supplierName: string;
  itemId: number;
  itemNameEn: string;
  unit: string;
  unitPrice: number;
  leadTimeDays: number;
  packSize: number;
  minOrderQty: number;
  preferred: boolean;
}

export interface SupplierItemRequest {
  supplierId: number;
  itemId: number;
  unitPrice: number;
  leadTimeDays: number;
  packSize: number;
  minOrderQty: number;
  preferred: boolean;
}

export interface ReorderOverview {
  itemId: number;
  averageDailyUsage: number;
  reorderPoint: number;
  onOrder: number;
  suggestedQuantity: number;
  enoughData: boolean;
  nextExpiry: string | null;
  expiringSoon: boolean;
}

export interface WasteReport {
  from: string;
  to: string;
  totalQty: number;
  totalValue: number;
  byReason: Array<{ reasonCode: string; quantity: number }>;
  byDay: Array<{ date: string; quantity: number; value: number }>;
}

export interface ExpiringItem {
  itemId: number;
  nameEn: string;
  nameMs: string | null;
  unit: string;
  quantity: number;
  expiryDate: string;
}

export interface ForecastEvaluation {
  itemId: number;
  itemName: string;
  method: string;
  mae: number;
  mape: number | null;
  periodFrom: string;
  periodTo: string;
}

export interface StockCountRequest {
  itemId: number;
  countedQuantity: number;
  reasonCode: string;
  note: string | null;
}

export interface ItemImportResult {
  imported: number;
  errors: Array<{ line: number; message: string }>;
}

export interface StockHistoryFilter {
  itemId?: number;
  type?: StockMovementType | 'ADJUST';
  mine?: boolean;
  limit?: number;
}
