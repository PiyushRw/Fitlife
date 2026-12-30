import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const migrations = new URL('../../supabase/migrations/', import.meta.url);

export function validateConnectionString(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL URL');
  }
  if (!['postgresql:', 'postgres:'].includes(url.protocol)) {
    throw new Error('DATABASE_URL must use the PostgreSQL protocol');
  }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      (url.searchParams.get('sslmode') !== 'verify-full' || url.searchParams.has('uselibpqcompat'))) {
    throw new Error('Remote DATABASE_URL requires sslmode=verify-full');
  }
  return url;
}

export function createPool(connectionString = process.env.DATABASE_URL) {
  validateConnectionString(connectionString);
  const pool = new pg.Pool({ connectionString, max: 4, connectionTimeoutMillis: 5000 });
  pool.on('error', () => console.error('Idle PostgreSQL connection closed unexpectedly'));
  return pool;
}

// Run explicitly against a fresh dedicated database; never migrate on request or startup.
export async function migrate(connectionString) {
  const pool = createPool(connectionString);
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '10s'");
    await client.query('SELECT pg_advisory_xact_lock(874312563)');
    await client.query(`
      CREATE SCHEMA IF NOT EXISTS fitlife;
      REVOKE ALL ON SCHEMA fitlife FROM PUBLIC;
      CREATE TABLE IF NOT EXISTS fitlife.schema_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE fitlife.schema_migrations ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON fitlife.schema_migrations FROM PUBLIC;
    `);
    const { rows } = await client.query('SELECT filename FROM fitlife.schema_migrations');
    const applied = new Set(rows.map(row => row.filename));
    for (const filename of (await readdir(migrations)).filter(name => /^\d+_[a-z0-9_]+\.sql$/.test(name)).sort()) {
      if (applied.has(filename)) continue;
      await client.query(await readFile(new URL(filename, migrations), 'utf8'));
      await client.query('INSERT INTO fitlife.schema_migrations (filename) VALUES ($1)', [filename]);
      applied.add(filename);
    }
    await client.query('COMMIT');
    return [...applied].sort();
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client?.release();
    await pool.end();
  }
}
