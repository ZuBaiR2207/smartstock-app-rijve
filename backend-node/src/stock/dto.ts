import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { Digits } from '../common/constraints';
import { IsNotBlank } from '../common/is-not-blank';
import type { StockMovementType } from '../db/database';

const TYPES: StockMovementType[] = ['IN', 'USAGE', 'WASTE', 'ADJUST'];

export class CreateStockMovementRequest {
  @IsInt({ message: 'must be an integer' })
  itemId!: number;

  @IsIn(TYPES, { message: 'must be one of IN, USAGE, WASTE, ADJUST' })
  type!: StockMovementType;

  @IsNumber({}, { message: 'must be a number' })
  @Min(0.001, { message: 'Quantity must be greater than zero' })
  @Digits(9, 3)
  quantity!: number;

  @IsOptional()
  @IsString({ message: 'must be a string' })
  @MaxLength(30, { message: 'size must be between 0 and 30' })
  reasonCode?: string | null;

  @IsOptional()
  @IsString({ message: 'must be a string' })
  @MaxLength(255, { message: 'size must be between 0 and 255' })
  note?: string | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'must be a date in YYYY-MM-DD format' })
  expiryDate?: string | null;
}

export class StockCountRequest {
  @IsInt({ message: 'must be an integer' })
  itemId!: number;

  @IsNumber({}, { message: 'must be a number' })
  @Min(0, { message: 'Counted quantity cannot be negative' })
  @Digits(9, 3)
  countedQuantity!: number;

  @IsNotBlank()
  @MaxLength(30, { message: 'size must be between 0 and 30' })
  reasonCode!: string;

  @IsOptional()
  @IsString({ message: 'must be a string' })
  @MaxLength(255, { message: 'size must be between 0 and 255' })
  note?: string | null;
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
