import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginRequest {
  @IsNotEmpty({ message: 'must not be blank' })
  @IsEmail({}, { message: 'must be a well-formed email address' })
  email!: string;

  @IsNotEmpty({ message: 'must not be blank' })
  @IsString({ message: 'must be a string' })
  password!: string;
}

export class ChangePasswordRequest {
  @IsNotEmpty({ message: 'must not be blank' })
  @IsString({ message: 'must be a string' })
  currentPassword!: string;

  @IsNotEmpty({ message: 'must not be blank' })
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
