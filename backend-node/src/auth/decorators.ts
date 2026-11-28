import { SetMetadata } from '@nestjs/common';
import type { Role } from '../db/database';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';

/** Login and the health probe are the only routes that skip the JWT guard. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/** Same meaning as @PreAuthorize("hasAnyRole('OWNER','MANAGER')"). */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
