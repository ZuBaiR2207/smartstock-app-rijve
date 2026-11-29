import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, Min } from 'class-validator';
import { Digits } from '../common/constraints';

/** Mirrors UpdateSettingsRequest in the Spring app. */
export class UpdateSettingsRequest {
  @IsNotEmpty({ message: 'must not be null' })
  @IsNumber({}, { message: 'must be a number' })
  @Digits(10, 2)
  @Min(0, { message: 'Threshold cannot be negative' })
  @Type(() => Number)
  approvalThreshold!: number;

  @IsNotEmpty({ message: 'must not be null' })
  @IsInt({ message: 'must be an integer' })
  @Min(1, { message: 'Forecast days must be at least 1' })
  @Type(() => Number)
  forecastDays!: number;

  @IsNotEmpty({ message: 'must not be null' })
  @IsInt({ message: 'must be an integer' })
  @Min(0, { message: 'Safety days cannot be negative' })
  @Type(() => Number)
  defaultSafetyDays!: number;
}

export interface SettingsResponse {
  approvalThreshold: number;
  forecastDays: number;
  defaultSafetyDays: number;
}
