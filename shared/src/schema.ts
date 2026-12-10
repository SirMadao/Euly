/** Numbered migrations. Never edit one that has shipped; add a new one. */
export const MIGRATIONS: Array<{ version: number; sql: string }> = [
  {
    version: 1,
    sql: `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE activity (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('study', 'practice')),
  colour TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE session (
  id TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL REFERENCES activity (id),
  mode TEXT NOT NULL CHECK (mode IN ('stopwatch', 'timer', 'pomodoro')),
  focus_ms INTEGER,
  break_ms INTEGER,
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE INDEX session_started ON session (started_at);
CREATE UNIQUE INDEX one_open_session ON session (coalesce(ended_at, 0)) WHERE ended_at IS NULL;

CREATE TABLE interval (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES session (id),
  phase TEXT NOT NULL CHECK (phase IN ('focus', 'break')),
  block INTEGER NOT NULL,
  scheduled INTEGER NOT NULL,
  start_at INTEGER NOT NULL,
  end_at INTEGER,
  deadline_at INTEGER
);
CREATE INDEX interval_session ON interval (session_id);
CREATE INDEX interval_start ON interval (start_at);

CREATE TABLE capture (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  triaged_at INTEGER,
  deleted INTEGER NOT NULL DEFAULT 0
);

-- Derived: recomputed from facts, never synced.
CREATE TABLE xp_ledger (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL,
  rule_version INTEGER NOT NULL,
  source_id TEXT NOT NULL,
  period TEXT NOT NULL,
  units INTEGER NOT NULL
);

-- Every fact change, ready for sync later.
CREATE TABLE outbox (
  op_id TEXT PRIMARY KEY,
  hlc TEXT NOT NULL,
  tbl TEXT NOT NULL,
  row_id TEXT NOT NULL,
  fields TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX outbox_hlc ON outbox (hlc);
`
  }
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]!.version;
