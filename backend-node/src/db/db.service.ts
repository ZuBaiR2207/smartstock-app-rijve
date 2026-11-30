import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Kysely, PostgresDialect, sql } from 'kysely';
import { Pool, types } from 'pg';
import { AppConfigService } from '../config/app-config.service';
import type { Database } from './database';

// DATE must stay a 'YYYY-MM-DD' string: node-postgres would otherwise turn it
// into a JS Date at local midnight, which shifts the day the API reports.
types.setTypeParser(types.builtins.DATE, (value) => value);
// BIGSERIAL arrives as text from pg. The Spring API serialises Long as a JSON
// number, so ids must be numbers here too.
types.setTypeParser(types.builtins.INT8, (value) => Number(value));
// NUMERIC keeps its default string parser on purpose: decimal.js does the maths.

@Injectable()
export class DbService implements OnModuleDestroy {
  private readonly logger = new Logger(DbService.name);
  private readonly pool: Pool;
  readonly db: Kysely<Database>;

  constructor(config: AppConfigService) {
    this.pool = new Pool({
      connectionString: config.databaseUrl,
      // Serverless platforms share one pool per warm instance, so keep it small
      // there (DB_POOL_MAX=3) to stay inside the provider's connection limit.
      max: config.dbPoolMax,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    // An idle client error must not take the process down.
    this.pool.on('error', (error) => {
      this.logger.error('Idle database client error', error.stack);
    });
    this.db = new Kysely<Database>({
      dialect: new PostgresDialect({ pool: this.pool }),
    });
  }

  async ping(): Promise<void> {
    await sql`select 1`.execute(this.db);
  }

  async onModuleDestroy(): Promise<void> {
    await this.db.destroy();
  }
}
