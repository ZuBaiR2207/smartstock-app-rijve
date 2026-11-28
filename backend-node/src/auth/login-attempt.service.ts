import { Injectable, Logger } from '@nestjs/common';
import { sql } from 'kysely';
import type { Selectable } from 'kysely';
import { AppConfigService } from '../config/app-config.service';
import type { UsersTable } from '../db/database';
import { DbService } from '../db/db.service';

/**
 * Counts wrong passwords per account. After the configured number of failures
 * the account locks for a while; a successful sign-in or a password change
 * clears both. Only real accounts accumulate failures, so the endpoint cannot
 * be used to discover which emails exist.
 */
@Injectable()
export class LoginAttemptService {
  private readonly logger = new Logger(LoginAttemptService.name);

  constructor(
    private readonly db: DbService,
    private readonly config: AppConfigService,
  ) {}

  async recordFailure(user: Selectable<UsersTable>): Promise<void> {
    const attempts = user.failed_login_attempts + 1;
    if (attempts >= this.config.lockoutAttempts) {
      this.logger.warn(
        `Account ${user.id} locked for ${this.config.lockoutMinutes} minutes after ${attempts} failed sign-in attempts`,
      );
      await this.db.db
        .updateTable('users')
        .set({
          failed_login_attempts: 0,
          locked_until: sql<Date>`now() + ${`${this.config.lockoutMinutes} minutes`}::interval`,
        })
        .where('id', '=', user.id)
        .execute();
      return;
    }

    await this.db.db
      .updateTable('users')
      .set({ failed_login_attempts: attempts })
      .where('id', '=', user.id)
      .execute();
  }

  async recordSuccess(user: Selectable<UsersTable>): Promise<void> {
    if (user.failed_login_attempts === 0 && user.locked_until === null) {
      return;
    }
    await this.db.db
      .updateTable('users')
      .set({ failed_login_attempts: 0, locked_until: null })
      .where('id', '=', user.id)
      .execute();
  }
}
