import { drizzle } from 'drizzle-orm/node-postgres';
import fs from 'fs';
import pkg from 'pg';
import * as schema from './schema';

const { Pool } = pkg;

/**
 * Resolve the PostgreSQL connection string.
 *
 * Precedence (first match wins):
 *   1. DATABASE_URL_FILE   — path to a file containing the URL (Coolify/Docker secrets)
 *   2. DATABASE_URL
 *   3. POSTGRES_URL
 *   4. NEON_DATABASE_URL
 *   5. Discrete vars (SQL_HOST / SQL_USER / SQL_PASSWORD / SQL_DB_NAME), defaulting to localhost
 */
function resolveConnectionString(): { value?: string; source: string } {
  if (process.env.DATABASE_URL_FILE) {
    return {
      value: fs.readFileSync(process.env.DATABASE_URL_FILE, 'utf8').trim(),
      source: 'DATABASE_URL_FILE',
    };
  }
  if (process.env.DATABASE_URL) return { value: process.env.DATABASE_URL, source: 'DATABASE_URL' };
  if (process.env.POSTGRES_URL) return { value: process.env.POSTGRES_URL, source: 'POSTGRES_URL' };
  if (process.env.NEON_DATABASE_URL) return { value: process.env.NEON_DATABASE_URL, source: 'NEON_DATABASE_URL' };
  return { source: 'SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME (localhost fallback)' };
}

/**
 * True when the connection is inside a trusted container network (Coolify
 * internal services, compose networks, localhost), where the PostgreSQL
 * server typically has SSL disabled entirely. External managed providers
 * (Aiven, Neon, RDS…) always get SSL unless explicitly disabled.
 *
 * Rule: any hostname without a dot is a Docker-network service name
 * (`postgres`, `pg-service`, Coolify's 12-char ids). Public domains always
 * contain a dot. Suffixes cover split-internal DNS names.
 */
function isInternalHost(hostname: string): boolean {
  return (
    !hostname.includes('.') ||
    hostname === 'localhost' ||
    hostname.endsWith('.docker') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.local')
  );
}

/** hostname:port/dbname — never logs credentials. */
function describeTarget(connectionString: string): string {
  try {
    const url = new URL(connectionString);
    return `${url.hostname}:${url.port || 5432}${url.pathname}`;
  } catch {
    return '<unparseable connection string>';
  }
}

export const createPool = () => {
  const { value: connectionString, source } = resolveConnectionString();

  // client_encoding must be UTF-8: on machines with a non-UTF-8 OS locale
  // (e.g. WIN1256 on Persian Windows), Persian text fails to insert otherwise.
  if (connectionString) {
    let host = '';
    try {
      host = new URL(connectionString).hostname;
    } catch {
      // describeTarget already reports unparseable strings
    }
    // Explicit sslmode in the URL always wins; otherwise detect internal networks.
    const sslDisabled =
      /sslmode=disable/i.test(connectionString) || isInternalHost(host);

    // Makes it visible in container logs (e.g. Coolify) which database is actually used.
    console.log(`[db] Connecting to PostgreSQL via ${source} → ${describeTarget(connectionString)} (ssl: ${sslDisabled ? 'off' : 'on'})`);

    return new Pool({
      connectionString,
      client_encoding: 'utf8',
      ssl: sslDisabled ? false : { rejectUnauthorized: false },
      connectionTimeoutMillis: 15000,
    });
  }

  console.warn(
    '[db] No connection string found (DATABASE_URL is empty) — falling back to SQL_HOST etc. ' +
      'On Coolify, set DATABASE_URL in the app\'s Environment Variables and Redeploy (a local .env file is gitignored and never reaches the container).'
  );

  return new Pool({
    host: process.env.SQL_HOST || 'localhost',
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    client_encoding: 'utf8',
    connectionTimeoutMillis: 15000,
  });
};

const pool = createPool();

pool.on('error', (err) => {
  console.error('Unexpected error on idle SQL pool client:', err);
});

export const db = drizzle(pool, { schema });
export { schema };
