import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { DbService } from '../db/db.service';
import { hashPassword } from './password';

/**
 * Seeds the first OWNER only when the users table is empty, exactly like the
 * Spring CommandLineRunner. A missing email or password is a warning, not a
 * crash, so the service still starts and can be configured.
 */
@Injectable()
export class OwnerBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OwnerBootstrapService.name);

  constructor(
    private readonly db: DbService,
    private readonly config: AppConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const { count } = await this.db.db
      .selectFrom('users')
      .select(({ fn }) => fn.countAll<string>().as('count'))
      .executeTakeFirstOrThrow();

    if (Number(count) > 0) {
      return;
    }

    const email = this.config.bootstrapOwnerEmail;
    const password = this.config.bootstrapOwnerPassword;
    if (email === '' || password === '') {
      this.logger.warn(
        'Users table is empty but BOOTSTRAP_OWNER_EMAIL / BOOTSTRAP_OWNER_PASSWORD ' +
          'are not set. No owner account was created. Set these env vars and restart.',
      );
      return;
    }

    await this.db.db
      .insertInto('users')
      .values({
        name: 'Owner',
        email,
        password_hash: await hashPassword(password),
        role: 'OWNER',
        active: true,
      })
      .execute();
    this.logger.log(`Bootstrap: created initial OWNER account for ${email}`);
  }
}
