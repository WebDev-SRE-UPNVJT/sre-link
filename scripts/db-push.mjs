import fs from "fs/promises";
import path from "path";
import { Pool } from "pg";

async function loadEnvFile() {
  const envPath = path.join(process.cwd(), ".env");
  try {
    const raw = await fs.readFile(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // .env optional if DATABASE_URL is already in environment
  }
}

async function main() {
  await loadEnvFile();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("Error: DATABASE_URL belum diisi di .env atau environment.");
    process.exit(1);
  }

  const schema = String(process.env.DB_SCHEMA || "link").trim();
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(schema)) {
    console.error(`Error: DB_SCHEMA "${schema}" tidak valid.`);
    process.exit(1);
  }

  const isLocal =
    databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1");

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 2,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    // 1. Ensure schema and users table exist before adding FK columns
    await pool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}";`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "${schema}"."users" (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'MEMBER',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 2. If un-normalized tables already exist, add normalized columns before indexes
    await pool.query(`
      DO $$
      BEGIN
        IF to_regclass('"${schema}"."links"') IS NOT NULL THEN
          ALTER TABLE "${schema}"."links"
            ADD COLUMN IF NOT EXISTS utm_source TEXT NULL,
            ADD COLUMN IF NOT EXISTS utm_medium TEXT NULL,
            ADD COLUMN IF NOT EXISTS utm_campaign TEXT NULL,
            ADD COLUMN IF NOT EXISTS created_by_user_id TEXT NULL REFERENCES "${schema}"."users"(id) ON DELETE SET NULL;
        END IF;

        IF to_regclass('"${schema}"."activity_logs"') IS NOT NULL THEN
          ALTER TABLE "${schema}"."activity_logs"
            ADD COLUMN IF NOT EXISTS slug_snapshot TEXT NULL,
            ADD COLUMN IF NOT EXISTS target_url_snapshot TEXT NULL;
        END IF;
      END $$;
    `);

    // 3. Apply full normalized schema (tables + indexes)
    const sqlPath = path.join(process.cwd(), "sql", "schema.sql");
    let sql = await fs.readFile(sqlPath, "utf8");
    if (schema !== "link") {
      sql = sql.replaceAll('"link"', `"${schema}"`);
    }
    await pool.query(sql);

    console.log(`Database schema "${schema}" berhasil diperbarui (users, links, click_events, activity_logs).`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Gagal memperbarui database:", err.message);
  process.exit(1);
});
