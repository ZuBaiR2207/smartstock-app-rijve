import { config as loadDotenv } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

let loaded = false;

/**
 * Loads the .env files the Spring app already uses, so local development needs
 * no second configuration file. dotenv never overwrites a variable that is
 * already set, which keeps real environment variables (Render, Docker) in charge.
 */
export function loadEnv(): void {
  if (loaded) {
    return;
  }
  loaded = true;

  const candidates = [
    resolve(__dirname, '..', '..', '.env'), // backend-node/.env
    resolve(__dirname, '..', '..', '..', '.env'), // project root .env
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '..', '.env'),
  ];

  for (const path of new Set(candidates)) {
    if (existsSync(path)) {
      loadDotenv({ path, quiet: true });
    }
  }
}
