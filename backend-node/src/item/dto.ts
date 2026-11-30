import {
  IsBoolean,
  IsDefined,
  IsInt,
  IsNumber,
  IsOptional,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Digits } from '../common/constraints';
import { IsNotBlank } from '../common/is-not-blank';

/**
 * CreateItemRequest / UpdateItemRequest. Quantity is absent on purpose:
 * R2 allows quantity changes only through stock movements.
 */
export class CreateItemRequest {
  @IsNotBlank()
  @MaxLength(60, { message: 'size must be between 0 and 60' })
  sku!: string;

  @IsNotBlank()
  @MaxLength(200, { message: 'size must be between 0 and 200' })
  nameEn!: string;

  @IsOptional()
  @MaxLength(200, { message: 'size must be between 0 and 200' })
  nameMs?: string | null;

  @IsNotBlank()
  @MaxLength(20, { message: 'size must be between 0 and 20' })
  unit!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'must be a number' })
  categoryId?: number | null;

  @IsDefined({ message: 'must not be null' })
  @IsBoolean({ message: 'must be a boolean' })
  perishable!: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'must be a number' })
  @Min(0, { message: 'Safety stock cannot be negative' })
  @Digits(9, 3)
  safetyStock?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'must be a number' })
  @Min(0, { message: 'Target level cannot be negative' })
  @Digits(9, 3)
  targetLevel?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'must be an integer' })
  @Min(1, { message: 'Review days must be at least 1' })
  reviewDays?: number | null;
}

export class UpdateItemRequest extends CreateItemRequest {}

export interface ItemResponse {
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

/** ItemPageResponse: the key is `items`, not `content`. */
export interface ItemPageResponse {
  items: ItemResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ItemImportRowError {
  line: number;
  message: string;
}

export interface ItemImportResponse {
  imported: number;
  errors: ItemImportRowError[];
}
