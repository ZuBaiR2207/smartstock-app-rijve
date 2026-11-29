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
 *
 * Each failure is one UPDATE, mirroring UserRepository.recordFailedLogin.
 * Reading the counter into JS and writing it back would let parallel guesses
 * overwrite each other, so ten concurrent attempts could never reach the
 * threshold. Postgres row-locks the UPDATE, so every attempt counts.
 */
@Injectable()
export class LoginAttemptService {
  private readonly logger = new Logger(LoginAttemptService.name);

  constructor(
    private readonly db: DbService,
    private readonly config: AppConfigService,
  ) {}

  async recordFailure(user: Selectable<UsersTable>): Promise<void> {
    const maxAttempts = this.config.lockoutAttempts;
    const lockUntil = new Date(Date.now() + this.config.lockoutMinutes * 60_000);

    const updated = await this.db.db
      .updateTable('users')
      .set({
        // Both expressions read the OLD row, so the lock decision and the reset
        // see the same counter value, exactly like the Java query.
        failed_login_attempts: sql<number>`
          CASE WHEN failed_login_attempts + 1 >= ${maxAttempts}
               THEN 0 ELSE failed_login_attempts + 1 END`,
        locked_until: sql<Date | null>`
          CASE WHEN failed_login_attempts + 1 >= ${maxAttempts}
               THEN ${lockUntil} ELSE locked_until END`,
      })
      .where('id', '=', user.id)
      .returning(['failed_login_attempts', 'locked_until'])
      .executeTakeFirst();

    if (updated?.locked_until != null) {
      this.logger.warn(
        `Account ${user.id} locked for ${this.config.lockoutMinutes} minutes after ${maxAttempts} failed sign-in attempts`,
      );
    }
  }

  async recordSuccess(user: Selectable<UsersTable>): Promise<void> {
    // The guard keeps a successful sign-in from writing when there is nothing
    // to clear, matching clearFailedLogins in the Java repository.
    await this.db.db
      .updateTable('users')
      .set({ failed_login_attempts: 0, locked_until: null })
      .where('id', '=', user.id)
      .where((eb) =>
        eb.or([
          eb('failed_login_attempts', '<>', 0),
          eb('locked_until', 'is not', null),
        ]),
      )
      .execute();
  }
}
