import { Pool } from "pg";

const SCHEMA_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function getDbSchema() {
  const raw = String(process.env.DB_SCHEMA || "link").trim();
  if (!SCHEMA_REGEX.test(raw)) {
    throw new Error(`Invalid DB_SCHEMA "${raw}". Use alphanumeric and underscore only.`);
  }
  return raw;
}

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  const isLocal =
    connectionString.includes("localhost") || connectionString.includes("127.0.0.1");

  return new Pool({
    connectionString,
    max: 5,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

export function getPool() {
  if (!hasDatabase()) return null;
  if (!globalThis.__sreLinkPool) {
    globalThis.__sreLinkPool = createPool();
  }
  return globalThis.__sreLinkPool;
}

export async function ensureSchema() {
  const pool = getPool();
  if (!pool) return null;

  if (!globalThis.__sreLinkSchemaReady) {
    const schema = getDbSchema();
    globalThis.__sreLinkSchemaReady = (async () => {
      await pool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}";`);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS "${schema}"."links" (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL,
          target_url TEXT NOT NULL,
          title TEXT NOT NULL,
          clicks INTEGER NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          expires_at TIMESTAMPTZ NULL,
          utm JSONB NULL,
          password_hash TEXT NULL,
          created_by JSONB NULL,
          analytics JSONB NOT NULL DEFAULT '{}'::jsonb,
          last_clicked_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS "links_slug_lower_idx"
        ON "${schema}"."links" (LOWER(slug));
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS "${schema}"."activity_logs" (
          id TEXT PRIMARY KEY,
          action TEXT NOT NULL,
          user_id TEXT NOT NULL,
          user_name TEXT NOT NULL,
          user_email TEXT NOT NULL DEFAULT '',
          user_role TEXT NOT NULL DEFAULT 'MEMBER',
          link_id TEXT NULL,
          slug TEXT NULL,
          target_url TEXT NULL,
          details TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS "activity_logs_created_at_idx"
        ON "${schema}"."activity_logs" (created_at DESC);
      `);

      await pool.query(`
        CREATE INDEX IF NOT EXISTS "activity_logs_user_id_idx"
        ON "${schema}"."activity_logs" (user_id);
      `);
    })().catch((err) => {
      globalThis.__sreLinkSchemaReady = null;
      throw err;
    });
  }

  await globalThis.__sreLinkSchemaReady;
  return { pool, schema: getDbSchema() };
}
