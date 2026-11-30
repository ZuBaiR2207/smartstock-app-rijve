import { Injectable } from '@nestjs/common';
import { resolveDatabaseUrl } from './database-url';
import { loadEnv } from './load-env';

const DEFAULT_ISSUER = 'smartstock-api';
const DEFAULT_EXPIRY_MINUTES = 60;

@Injectable()
export class AppConfigService {
  private readonly values: {
    port: number;
    databaseUrl: string;
    jwtSecret: string;
    jwtIssuer: string;
    jwtExpiryMinutes: number;
    lockoutAttempts: number;
    lockoutMinutes: number;
    corsAllowedOrigins: string[];
    bootstrapOwnerEmail: string;
    bootstrapOwnerPassword: string;
    timezone: string;
    autoDraftEnabled: boolean;
    autoDraftCron: string;
    scheduleEnabled: boolean;
    cronSecret: string;
    dbPoolMax: number;
  };

  constructor() {
    loadEnv();
    this.values = {
      port: number(process.env.PORT, 8080),
      databaseUrl: resolveDatabaseUrl(),
      jwtSecret: requiredSecret(),
      jwtIssuer: process.env.JWT_ISSUER?.trim() || DEFAULT_ISSUER,
      jwtExpiryMinutes: number(process.env.JWT_EXPIRY_MINUTES, DEFAULT_EXPIRY_MINUTES),
      lockoutAttempts: number(process.env.AUTH_LOCKOUT_ATTEMPTS, 5),
      lockoutMinutes: number(process.env.AUTH_LOCKOUT_MINUTES, 15),
      corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS ?? 'http://localhost:5173')
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
      bootstrapOwnerEmail: process.env.BOOTSTRAP_OWNER_EMAIL?.trim() ?? '',
      bootstrapOwnerPassword: process.env.BOOTSTRAP_OWNER_PASSWORD ?? '',
      // Every date the API reports is a Kuala Lumpur date, exactly like the Spring app.
      timezone: process.env.APP_TIMEZONE?.trim() || 'Asia/Kuala_Lumpur',
      autoDraftEnabled: bool(process.env.AUTO_DRAFT_ENABLED, true),
      autoDraftCron: process.env.AUTO_DRAFT_CRON?.trim() || '0 30 0 * * *',
      // Serverless platforms (Vercel) keep no long-lived process, so the in-process
      // timers never fire; there the jobs are triggered by Vercel Cron instead.
      scheduleEnabled: bool(process.env.SCHEDULE_ENABLED, true),
      // Shared secret Vercel Cron sends as `Authorization: Bearer <CRON_SECRET>`.
      cronSecret: process.env.CRON_SECRET?.trim() ?? '',
      dbPoolMax: number(process.env.DB_POOL_MAX, 10),
    };
  }

  get port(): number {
    return this.values.port;
  }

  get databaseUrl(): string {
    return this.values.databaseUrl;
  }

  get jwtSecret(): string {
    return this.values.jwtSecret;
  }

  get jwtIssuer(): string {
    return this.values.jwtIssuer;
  }

  get jwtExpiryMinutes(): number {
    return this.values.jwtExpiryMinutes;
  }

  get lockoutAttempts(): number {
    return this.values.lockoutAttempts;
  }

  get lockoutMinutes(): number {
    return this.values.lockoutMinutes;
  }

  get corsAllowedOrigins(): string[] {
    return this.values.corsAllowedOrigins;
  }

  get bootstrapOwnerEmail(): string {
    return this.values.bootstrapOwnerEmail;
  }

  get bootstrapOwnerPassword(): string {
    return this.values.bootstrapOwnerPassword;
  }

  get timezone(): string {
    return this.values.timezone;
  }

  get autoDraftEnabled(): boolean {
    return this.values.autoDraftEnabled;
  }

  get autoDraftCron(): string {
    return this.values.autoDraftCron;
  }

  get scheduleEnabled(): boolean {
    return this.values.scheduleEnabled;
  }

  get cronSecret(): string {
    return this.values.cronSecret;
  }

  get dbPoolMax(): number {
    return this.values.dbPoolMax;
  }
}

function number(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Expected a number, got "${raw}"`);
  }
  return parsed;
}

function bool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  return raw.trim().toLowerCase() === 'true';
}

/**
 * Mirrors the Spring rules: a missing secret fails fast, and a short one is
 * rejected because HS256 needs at least 256 bits of key material.
 */
function requiredSecret(): string {
  const secret = process.env.JWT_SECRET ?? '';
  if (secret.trim() === '') {
    throw new Error(
      'JWT_SECRET is not set. Put it in the project root .env ' +
        '(see .env.example) or in the environment. ' +
        'Generate one with: openssl rand -base64 48',
    );
  }
  const bytes = Buffer.byteLength(secret, 'utf8');
  if (bytes < 32) {
    throw new Error(
      `JWT_SECRET must be at least 32 bytes, got ${bytes}. ` +
        'Generate one with: openssl rand -base64 48',
    );
  }
  return secret;
}
