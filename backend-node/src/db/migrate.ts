import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { loadEnv } from '../config/load-env';
import { resolveDatabaseUrl } from '../config/database-url';

/**
 * The schema has exactly one home: the Flyway directory the Spring app uses.
 * Copying those files here would let the two drift, so this runner applies the
 * same SQL in version order and records what it did in its own table.
 *
 * - A database already migrated by Flyway is recognised through
 *   flyway_schema_history, so pointing the Node app at the existing Neon
 *   database does not try to recreate tables.
 * - An applied file whose bytes changed is reported instead of silently
 *   ignored, because editing an applied migration is forbidden.
 */

const MIGRATION_DIR = resolve(
  __dirname,
  '..',
  '..',
  '..',
  'backend',
  'src',
  'main',
  'resources',
  'db',
  'migration',
);

interface MigrationFile {
  version: number;
  name: string;
  path: string;
  checksum: string;
}

function migrationFiles(): MigrationFile[] {
  return readdirSync(MIGRATION_DIR)
    .map((file) => /^V(\d+)__(.+)\.sql$/.exec(file))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => {
      const path = resolve(MIGRATION_DIR, match[0]);
      return {
        version: Number(match[1]),
        name: match[2],
        path,
        checksum: createHash('sha256').update(readFileSync(path)).digest('hex'),
      };
    })
    .sort((a, b) => a.version - b.version);
}

async function main(): Promise<void> {
  loadEnv();
  const client = new Client({ connectionString: resolveDatabaseUrl() });
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS node_schema_migrations (
        version    INTEGER PRIMARY KEY,
        name       TEXT NOT NULL,
        checksum   TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await backfillFromFlyway(client);

    const applied = new Map<number, string>();
    const rows = await client.query<{ version: number; checksum: string }>(
      'SELECT version, checksum FROM node_schema_migrations',
    );
    for (const row of rows.rows) {
      applied.set(row.version, row.checksum);
    }

    let pending = 0;
    for (const file of migrationFiles()) {
      const known = applied.get(file.version);
      if (known !== undefined) {
        if (known !== '' && known !== file.checksum) {
          throw new Error(
            `Migration V${file.version}__${file.name}.sql has changed since it was applied. ` +
              'Applied migrations are immutable: add a new V<next>__description.sql instead.',
          );
        }
        continue;
      }

      pending += 1;
      process.stdout.write(`applying V${file.version}__${file.name} ... `);
      await client.query('BEGIN');
      try {
        await client.query(readFileSync(file.path, 'utf8'));
        await client.query(
          'INSERT INTO node_schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
          [file.version, file.name, file.checksum],
        );
        await client.query('COMMIT');
        process.stdout.write('ok\n');
      } catch (error) {
        await client.query('ROLLBACK');
        process.stdout.write('failed\n');
        throw error;
      }
    }

    process.stdout.write(
      pending === 0 ? 'Schema already up to date.\n' : `${pending} migration(s) applied.\n`,
    );
  } finally {
    await client.end();
  }
}

/** A database the Spring app already owns keeps its history; do not replay it. */
async function backfillFromFlyway(client: Client): Promise<void> {
  const present = await client.query<{ present: boolean }>(
    "SELECT to_regclass('public.flyway_schema_history') IS NOT NULL AS present",
  );
  if (!present.rows[0]?.present) {
    return;
  }

  const history = await client.query<{ version: string | null; description: string | null }>(
    'SELECT version, description FROM flyway_schema_history WHERE success = true AND version IS NOT NULL',
  );
  for (const row of history.rows) {
    const version = Number(row.version);
    if (!Number.isInteger(version)) {
      continue;
    }
    await client.query(
      `INSERT INTO node_schema_migrations (version, name, checksum)
       VALUES ($1, $2, '')
       ON CONFLICT (version) DO NOTHING`,
      [version, row.description ?? 'applied by flyway'],
    );
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
