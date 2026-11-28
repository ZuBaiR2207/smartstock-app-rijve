/**
 * One place that decides which database the service talks to, shared by the
 * Nest app and the migration script.
 */
export function resolveDatabaseUrl(): string {
  const explicit = process.env.DATABASE_URL?.trim();
  if (explicit) {
    return explicit;
  }
  const host = process.env.DB_HOST?.trim() || 'localhost';
  const port = process.env.DB_PORT?.trim() || '5432';
  const name = process.env.DB_NAME?.trim() || 'smartstock';
  const user = process.env.DB_USER?.trim() || 'smartstock';
  const password = process.env.DB_PASSWORD ?? 'change_me';
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${name}`;
}
