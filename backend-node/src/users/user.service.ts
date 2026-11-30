import { Injectable } from '@nestjs/common';
import { hashPassword } from '../auth/password';
import { ConflictError, NotFoundError } from '../common/errors';
import type { Role } from '../db/database';
import { DbService } from '../db/db.service';
import type { CreateUserRequest, PatchUserRequest, UserResponse } from './dto';

@Injectable()
export class UserService {
  constructor(private readonly db: DbService) {}

  async listAll(): Promise<UserResponse[]> {
    const rows = await this.db.db
      .selectFrom('users')
      .selectAll()
      .orderBy('id', 'asc')
      .execute();
    return rows.map(toResponse);
  }

  async create(request: CreateUserRequest): Promise<UserResponse> {
    const existing = await this.db.db
      .selectFrom('users')
      .select('id')
      .where('email', '=', request.email)
      .executeTakeFirst();
    if (existing) {
      throw new ConflictError(`Email already in use: ${request.email}`);
    }

    const row = await this.db.db
      .insertInto('users')
      .values({
        name: request.name,
        email: request.email,
        password_hash: await hashPassword(request.password),
        role: request.role,
        active: true,
        locked_until: null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toResponse(row);
  }

  async patch(
    id: number,
    request: PatchUserRequest,
    requesterId: number,
  ): Promise<UserResponse> {
    const user = await this.db.db
      .selectFrom('users')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    if (!user) {
      throw new NotFoundError(`User not found: ${id}`);
    }

    if (request.active === false) {
      if (id === requesterId) {
        throw new ConflictError('You cannot deactivate your own account');
      }
      if (user.role === 'OWNER' && (await this.activeOwners()) <= 1) {
        throw new ConflictError('Cannot deactivate the last active OWNER');
      }
    }

    if (request.role != null && request.role !== user.role) {
      if (id === requesterId) {
        throw new ConflictError('You cannot change your own role');
      }
      if (
        user.role === 'OWNER' &&
        request.role !== 'OWNER' &&
        (await this.activeOwners()) <= 1
      ) {
        throw new ConflictError('Cannot demote the last active OWNER');
      }
    }

    const row = await this.db.db
      .updateTable('users')
      .set({
        role: request.role ?? user.role,
        active: request.active ?? user.active,
      })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
    return toResponse(row);
  }

  private async activeOwners(): Promise<number> {
    const row = await this.db.db
      .selectFrom('users')
      .select(({ fn }) => fn.countAll<string>().as('count'))
      .where('role', '=', 'OWNER')
      .where('active', '=', true)
      .executeTakeFirstOrThrow();
    return Number(row.count);
  }
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  created_at: Date;
}

function toResponse(row: UserRow): UserResponse {
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    active: row.active,
    createdAt: row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at),
  };
}
