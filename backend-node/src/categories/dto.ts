import { MaxLength } from 'class-validator';
import { IsNotBlank } from '../common/is-not-blank';

export class CreateCategoryRequest {
  @MaxLength(100, { message: 'size must be between 0 and 100' })
  @IsNotBlank()
  name!: string;
}

export interface CategoryResponse {
  id: number;
  name: string;
}
