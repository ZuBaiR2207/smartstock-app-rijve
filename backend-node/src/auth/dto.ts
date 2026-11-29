import { IsEmail, IsString, MinLength } from 'class-validator';
import { IsNotBlank } from '../common/is-not-blank';

export class LoginRequest {
  @IsNotBlank()
  @IsEmail({}, { message: 'must be a well-formed email address' })
  email!: string;

  @IsNotBlank()
  @IsString({ message: 'must be a string' })
  password!: string;
}

export class ChangePasswordRequest {
  @IsNotBlank()
  @IsString({ message: 'must be a string' })
  currentPassword!: string;

  @IsNotBlank()
  @MinLength(12, { message: 'Password must be at least 12 characters' })
  newPassword!: string;
}

export interface AuthResponse {
  token: string;
  expiresIn: number;
}

export interface MeResponse {
  id: number;
  name: string;
  email: string;
  role: string;
}
