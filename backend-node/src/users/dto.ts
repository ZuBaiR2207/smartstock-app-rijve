import { IsBoolean, IsEmail, IsIn, IsOptional, MinLength } from 'class-validator';
import { IsNotBlank } from '../common/is-not-blank';
import type { Role } from '../db/database';

export const ROLES: readonly Role[] = ['OWNER', 'MANAGER', 'STAFF'];

export class CreateUserRequest {
  @IsNotBlank()
  name!: string;

  @IsNotBlank()
  @IsEmail({}, { message: 'must be a well-formed email address' })
  email!: string;

  @IsNotBlank()
  @MinLength(12, { message: 'Password must be at least 12 characters' })
  password!: string;

  @IsIn(ROLES, {
    message: 'must be one of the following values: OWNER, MANAGER, STAFF',
  })
  role!: Role;
}

/** Both fields are optional; a null means "leave it alone", like the Java record. */
export class PatchUserRequest {
  @IsOptional()
  @IsIn(ROLES, {
    message: 'must be one of the following values: OWNER, MANAGER, STAFF',
  })
  role?: Role | null;

  @IsOptional()
  @IsBoolean({ message: 'must be a boolean' })
  active?: boolean | null;
}

export interface UserResponse {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
}
