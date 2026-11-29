import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import type { Selectable } from 'kysely';
import { AccountLockedError, BusinessError, NotFoundError, UnauthorizedError } from '../common/errors';
import { AppConfigService } from '../config/app-config.service';
import type { UsersTable } from '../db/database';
import { DbService } from '../db/db.service';
import type { AuthResponse } from './dto';
import type { ChangePasswordRequest } from './dto';
import { DUMMY_HASH, hashPassword, verifyPassword, type AuthUser } from './password';
import { LoginAttemptService } from './login-attempt.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DbService,
    private readonly config: AppConfigService,
    private readonly jwt: JwtService,
    private readonly loginAttempts: LoginAttemptService,
  ) {}

  async login(email: string, password: string): Promise<AuthResponse> {
    const user = await this.db.db
      .selectFrom('users')
      .selectAll()
      .where('email', '=', email)
      .executeTakeFirst();

    if (user && this.isLocked(user)) {
      throw new AccountLockedError(this.lockedMessage(user));
    }

    // Always run BCrypt, even for an unknown email, to keep timing flat.
    const hashToCheck = user ? user.password_hash : DUMMY_HASH;
    const passwordMatches = await verifyPassword(password, hashToCheck);

    if (!user || !passwordMatches || !user.active) {
      // Only a real account accumulates failures; an unknown email has nothing to lock.
      if (user && !passwordMatches) {
        await this.loginAttempts.recordFailure(user);
      }
      throw new UnauthorizedError('Invalid email or password');
    }

    await this.loginAttempts.recordSuccess(user);
    return this.issue(user);
  }

  /** Issues a fresh token for an already authenticated user, without a second password. */
  async refresh(user: AuthUser): Promise<AuthResponse> {
    return this.issue(user);
  }

  async changePassword(userId: number, request: ChangePasswordRequest): Promise<void> {
    const user = await this.db.db
      .selectFrom('users')
      .selectAll()
      .where('id', '=', userId)
      .executeTakeFirst();
    if (!user) {
      throw new NotFoundError(`User not found: ${userId}`);
    }

    if (!(await verifyPassword(request.currentPassword, user.password_hash))) {
      throw new UnauthorizedError('Current password is incorrect');
    }
    if (await verifyPassword(request.newPassword, user.password_hash)) {
      throw new BusinessError('The new password must be different from the current one');
    }

    await this.db.db
      .updateTable('users')
      .set({
        password_hash: await hashPassword(request.newPassword),
        // A password change also clears any lockout.
        failed_login_attempts: 0,
        locked_until: null,
      })
      .where('id', '=', userId)
      .execute();
  }

  private isLocked(user: Selectable<UsersTable>): boolean {
    // != null, not !== null: a missing column must not throw a TypeError here.
    return user.locked_until != null && user.locked_until.getTime() > Date.now();
  }

  private lockedMessage(user: Selectable<UsersTable>): string {
    const remainingMs = (user.locked_until as Date).getTime() - Date.now();
    const minutes = Math.max(1, Math.floor(remainingMs / 60_000) + 1);
    return (
      'Too many failed sign-in attempts. Try again in ' +
      minutes +
      (minutes === 1 ? ' minute.' : ' minutes.')
    );
  }

  private async issue(user: Pick<AuthUser, 'id' | 'name' | 'role'>): Promise<AuthResponse> {
    const token = await this.jwt.signAsync(
      { role: user.role, name: user.name },
      {
        subject: String(user.id),
        // Unique per token, so a refresh is visibly a new token and each is traceable.
        jwtid: randomUUID(),
        expiresIn: this.config.jwtExpiryMinutes * 60,
        issuer: this.config.jwtIssuer,
        algorithm: 'HS256',
      },
    );
    return { token, expiresIn: this.config.jwtExpiryMinutes * 60 };
  }
}
