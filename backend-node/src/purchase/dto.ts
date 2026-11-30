import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDefined,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Digits } from '../common/constraints';
import type { PurchaseOrderStatus } from '../db/database';

/** A day in Kuala Lumpur, never an instant: same shape as the Java LocalDate. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class PurchaseOrderLineRequest {
  @IsDefined({ message: 'must not be null' })
  @IsInt({ message: 'must be an integer' })
  itemId!: number;

  @IsDefined({ message: 'must not be null' })
  @IsNumber({}, { message: 'must be a number' })
  @Min(0.001, { message: 'Quantity must be greater than zero' })
  @Digits(9, 3)
  quantity!: number;
}

export class CreatePurchaseOrderRequest {
  @IsDefined({ message: 'must not be null' })
  @IsInt({ message: 'must be an integer' })
  supplierId!: number;

  @IsOptional()
  @Matches(ISO_DATE, { message: 'must be a date in YYYY-MM-DD format' })
  expectedDate?: string | null;

  @IsOptional()
  @IsString({ message: 'must be a string' })
  @MaxLength(500, { message: 'size must be between 0 and 500' })
  notes?: string | null;

  @IsDefined({ message: 'must not be null' })
  @IsArray({ message: 'must be a list' })
  @ArrayNotEmpty({ message: 'An order needs at least one line' })
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderLineRequest)
  lines!: PurchaseOrderLineRequest[];
}

export class FromSuggestionsRequest {
  @IsDefined({ message: 'must not be null' })
  @IsArray({ message: 'must be a list' })
  @ArrayNotEmpty({ message: 'Choose at least one item' })
  @IsInt({ each: true, message: 'must be an integer' })
  itemIds!: number[];
}

export class ReceiveLineRequest {
  @IsDefined({ message: 'must not be null' })
  @IsInt({ message: 'must be an integer' })
  poItemId!: number;

  @IsDefined({ message: 'must not be null' })
  @IsNumber({}, { message: 'must be a number' })
  @Min(0.001, { message: 'Quantity must be greater than zero' })
  @Digits(9, 3)
  quantity!: number;

  @IsOptional()
  @Matches(ISO_DATE, { message: 'must be a date in YYYY-MM-DD format' })
  expiryDate?: string | null;
}

export class ReceiveRequest {
  @IsDefined({ message: 'must not be null' })
  @IsArray({ message: 'must be a list' })
  @ArrayNotEmpty({ message: 'Choose at least one line to receive' })
  @ValidateNested({ each: true })
  @Type(() => ReceiveLineRequest)
  lines!: ReceiveLineRequest[];
}

export interface PurchaseOrderLineResponse {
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

export interface PurchaseOrderResponse {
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
  items: PurchaseOrderLineResponse[];
}

export interface PurchaseOrderHistoryResponse {
  id: number;
  fromStatus: PurchaseOrderStatus | null;
  toStatus: PurchaseOrderStatus;
  actorName: string | null;
  note: string | null;
  createdAt: string;
}

export interface ReceiveResponse {
  order: PurchaseOrderResponse;
  warnings: string[];
}

export interface FromSuggestionsResponse {
  orders: PurchaseOrderResponse[];
  skippedItems: string[];
}

export interface AutoReorderResponse {
  drafted: PurchaseOrderResponse[];
  skipped: string[];
}
