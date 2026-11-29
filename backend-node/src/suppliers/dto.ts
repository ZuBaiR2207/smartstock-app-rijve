import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Digits } from '../common/constraints';
import { IsNotBlank } from '../common/is-not-blank';

/** Mirrors SupplierRequest in the Spring app. */
export class SupplierRequest {
  @MaxLength(150, { message: 'size must be between 0 and 150' })
  @IsNotBlank()
  name!: string;

  @IsOptional()
  @MaxLength(40, { message: 'size must be between 0 and 40' })
  phone?: string | null;

  // Hibernate's @Email accepts null and the empty string; only a non-empty
  // value is actually checked, so ValidateIf skips blank optional emails.
  @ValidateIf((_object, value: unknown) => value !== null && value !== undefined && value !== '')
  @MaxLength(150, { message: 'size must be between 0 and 150' })
  @IsEmail({}, { message: 'must be a well-formed email address' })
  email?: string | null;

  @IsOptional()
  @MaxLength(255, { message: 'size must be between 0 and 255' })
  address?: string | null;
}

/** Mirrors SupplierItemRequest, including its @Digits and @DecimalMin rules. */
export class SupplierItemRequest {
  @IsNotEmpty({ message: 'must not be null' })
  @IsInt({ message: 'must be an integer' })
  @Type(() => Number)
  supplierId!: number;

  @IsNotEmpty({ message: 'must not be null' })
  @IsInt({ message: 'must be an integer' })
  @Type(() => Number)
  itemId!: number;

  @IsNotEmpty({ message: 'must not be null' })
  @IsNumber({}, { message: 'must be a number' })
  @Digits(10, 2)
  @Min(0, { message: 'Price cannot be negative' })
  @Type(() => Number)
  unitPrice!: number;

  @IsNotEmpty({ message: 'must not be null' })
  @IsInt({ message: 'must be an integer' })
  @Min(0, { message: 'Lead time cannot be negative' })
  @Type(() => Number)
  leadTimeDays!: number;

  @IsNotEmpty({ message: 'must not be null' })
  @IsNumber({}, { message: 'must be a number' })
  @Digits(9, 3)
  @Min(0.001, { message: 'Pack size must be greater than zero' })
  @Type(() => Number)
  packSize!: number;

  @IsNotEmpty({ message: 'must not be null' })
  @IsNumber({}, { message: 'must be a number' })
  @Digits(9, 3)
  @Min(0, { message: 'Minimum order cannot be negative' })
  @Type(() => Number)
  minOrderQty!: number;

  @IsNotEmpty({ message: 'must not be null' })
  @IsBoolean({ message: 'must be a boolean' })
  preferred!: boolean;
}

export interface SupplierResponse {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  active: boolean;
}

export interface SupplierItemResponse {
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
