-- Dedicated PostgreSQL schema for SRE Link (safe to run alongside other projects in 1 database)
CREATE SCHEMA IF NOT EXISTS "link";

CREATE TABLE IF NOT EXISTS "link"."links" (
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

CREATE UNIQUE INDEX IF NOT EXISTS "links_slug_lower_idx"
ON "link"."links" (LOWER(slug));

CREATE TABLE IF NOT EXISTS "link"."activity_logs" (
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

CREATE INDEX IF NOT EXISTS "activity_logs_created_at_idx"
ON "link"."activity_logs" (created_at DESC);

CREATE INDEX IF NOT EXISTS "activity_logs_user_id_idx"
ON "link"."activity_logs" (user_id);
