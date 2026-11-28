import { compare, hash } from 'bcryptjs';
import type { Role } from '../db/database';

export const BCRYPT_ROUNDS = 10;

/**
 * The exact dummy hash the Spring app compares against when an email is
 * unknown, so sign-in timing does not reveal which accounts exist.
 */
export const DUMMY_HASH = '$2a$10$7EqJtq98hPqEX7fNZaFWoO4s3IURcVDxpUHIHIeNqOGLPqNqIJuJa';

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, BCRYPT_ROUNDS);
}

export function verifyPassword(plain: string, hashed: string): Promise<boolean> {
  return compare(plain, hashed);
}

/** The authenticated caller, attached to the request by JwtAuthGuard. */
export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}
