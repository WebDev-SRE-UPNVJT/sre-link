-- Normalized PostgreSQL schema for SRE Link (3NF) inside dedicated "link" schema
CREATE SCHEMA IF NOT EXISTS "link";

CREATE TABLE IF NOT EXISTS "link"."users" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'MEMBER',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "link"."links" (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  target_url TEXT NOT NULL,
  title TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NULL,
  password_hash TEXT NULL,
  utm_source TEXT NULL,
  utm_medium TEXT NULL,
  utm_campaign TEXT NULL,
  created_by_user_id TEXT NULL REFERENCES "link"."users"(id) ON DELETE SET NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  last_clicked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS "links_slug_lower_idx"
ON "link"."links" (LOWER(slug));

CREATE INDEX IF NOT EXISTS "links_created_by_idx"
ON "link"."links" (created_by_user_id);

CREATE TABLE IF NOT EXISTS "link"."click_events" (
  id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL REFERENCES "link"."links"(id) ON DELETE CASCADE,
  clicked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  device TEXT NOT NULL,
  browser TEXT NOT NULL,
  os TEXT NOT NULL,
  referrer TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "click_events_link_time_idx"
ON "link"."click_events" (link_id, clicked_at DESC);

CREATE TABLE IF NOT EXISTS "link"."activity_logs" (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "link"."users"(id) ON DELETE CASCADE,
  link_id TEXT NULL REFERENCES "link"."links"(id) ON DELETE SET NULL,
  slug_snapshot TEXT NULL,
  target_url_snapshot TEXT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "activity_logs_created_at_idx"
ON "link"."activity_logs" (created_at DESC);

CREATE INDEX IF NOT EXISTS "activity_logs_user_id_idx"
ON "link"."activity_logs" (user_id);
