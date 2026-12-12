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
  },
  {
    // Security review H9: keep the credited activity and kind on every interval,
    // allow one open interval per session, reject negative durations.
    version: 2,
    sql: `
ALTER TABLE interval ADD COLUMN activity_id TEXT REFERENCES activity (id);
ALTER TABLE interval ADD COLUMN kind TEXT CHECK (kind IN ('study', 'practice'));
ALTER TABLE interval ADD COLUMN kind_inferred INTEGER NOT NULL DEFAULT 0;
UPDATE interval SET
  activity_id = (SELECT s.activity_id FROM session s WHERE s.id = interval.session_id),
  kind = (SELECT a.kind FROM session s JOIN activity a ON a.id = s.activity_id WHERE s.id = interval.session_id),
  kind_inferred = 1;
CREATE UNIQUE INDEX one_open_interval ON interval (session_id) WHERE end_at IS NULL;
CREATE TRIGGER interval_valid_insert BEFORE INSERT ON interval
  WHEN NEW.end_at IS NOT NULL AND NEW.end_at < NEW.start_at
  BEGIN SELECT RAISE(ABORT, 'interval ends before it starts'); END;
CREATE TRIGGER interval_valid_update BEFORE UPDATE OF start_at, end_at ON interval
  WHEN NEW.end_at IS NOT NULL AND NEW.end_at < NEW.start_at
  BEGIN SELECT RAISE(ABORT, 'interval ends before it starts'); END;
CREATE TRIGGER session_valid_update BEFORE UPDATE OF ended_at ON session
  WHEN NEW.ended_at IS NOT NULL AND NEW.ended_at < NEW.started_at
  BEGIN SELECT RAISE(ABORT, 'session ends before it starts'); END;
-- Receipts for logical mutations, so a retried request applies once (review H2).
CREATE TABLE mutation (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
-- The XP rule changed (review H8); the ledger is derived and is rebuilt.
DELETE FROM xp_ledger;
`
  },
  {
    // Academy (week 2): cached read-only Sheet snapshots and editable exam papers.
    version: 3,
    sql: `
CREATE TABLE academy_snapshot (
  subject TEXT PRIMARY KEY,
  fetched_at INTEGER NOT NULL,
  rows TEXT NOT NULL
);
CREATE TABLE exam (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  board TEXT NOT NULL,
  paper TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  session TEXT NOT NULL DEFAULT 'PM' CHECK (session IN ('AM', 'PM')),
  minutes INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
`
  },
  {
    // Forge: data-defined studios. Definitions are versioned so old evidence keeps its criteria.
    version: 4,
    sql: `
CREATE TABLE studio (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  template TEXT NOT NULL,
  activity_id TEXT REFERENCES activity (id),
  def_version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE studio_def (
  studio_id TEXT NOT NULL REFERENCES studio (id),
  version INTEGER NOT NULL,
  definition TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (studio_id, version)
);
CREATE TABLE forge_measurement (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studio (id),
  def_version INTEGER NOT NULL,
  measure_key TEXT NOT NULL,
  value REAL NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  observed_on TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE forge_evidence (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studio (id),
  def_version INTEGER NOT NULL,
  skill_key TEXT NOT NULL,
  criterion_key TEXT NOT NULL,
  observed_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  reference TEXT NOT NULL DEFAULT '',
  self_assessed INTEGER NOT NULL DEFAULT 1,
  measurement_id TEXT REFERENCES forge_measurement (id),
  value REAL,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
`
  },
  {
    // Athena: library catalogue, notes and highlights, links, collections and reading lists.
    version: 5,
    sql: `
CREATE TABLE athena_item (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('book', 'article', 'paper', 'video', 'podcast', 'course', 'website', 'quotation')),
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  url_key TEXT,
  file_ref TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'want' CHECK (status IN ('want', 'in-progress', 'finished')),
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  progress_unit TEXT,
  progress_value REAL,
  progress_total REAL,
  tags TEXT NOT NULL DEFAULT '[]',
  quote_text TEXT NOT NULL DEFAULT '',
  in_cockpit INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX athena_item_url ON athena_item (url_key) WHERE url_key IS NOT NULL;
CREATE TABLE athena_note (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES athena_item (id),
  kind TEXT NOT NULL CHECK (kind IN ('note', 'highlight')),
  text TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  locator TEXT NOT NULL DEFAULT '',
  seconds INTEGER,
  in_quotes INTEGER NOT NULL DEFAULT 0,
  in_cockpit INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE athena_link (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES athena_item (id),
  target_type TEXT NOT NULL CHECK (target_type IN ('studio', 'subject')),
  target_id TEXT NOT NULL,
  label TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE athena_group (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('collection', 'list')),
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE athena_member (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES athena_group (id),
  item_id TEXT NOT NULL REFERENCES athena_item (id),
  position REAL NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
`
  },
  {
    // Session review: a long or 04:00-crossing stopwatch, or one with contradictory clock
    // readings, is saved on Finish with its original observations; XP waits for a decision.
    version: 6,
    sql: `
CREATE TABLE session_review (
  session_id TEXT PRIMARY KEY REFERENCES session (id),
  reasons TEXT NOT NULL,
  observed TEXT NOT NULL,
  decision TEXT CHECK (decision IN ('kept', 'trimmed', 'corrected')),
  decided_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX session_review_pending ON session_review (session_id) WHERE decision IS NULL;
`
  },
  {
    // Forge definition editor: a per-take quality confirmation, and explicit decisions to carry
    // an older record into a revised criterion (never implied).
    version: 7,
    sql: `
ALTER TABLE forge_evidence ADD COLUMN quality_ok INTEGER;
CREATE TABLE forge_carry (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studio (id),
  version INTEGER NOT NULL,
  skill_key TEXT NOT NULL,
  criterion_key TEXT NOT NULL,
  evidence_id TEXT NOT NULL REFERENCES forge_evidence (id),
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX forge_carry_once ON forge_carry (studio_id, version, skill_key, criterion_key, evidence_id) WHERE deleted = 0;
`
  },
  {
    // Forge studio v2: named sections and linked Markdown pages. Titles are unique per studio
    // (links resolve by title). source_path/source_hash remember an Obsidian import so a
    // re-import proposes no duplicates; import_batch lets a whole import be undone.
    version: 8,
    sql: `
CREATE TABLE forge_section (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studio (id),
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  page_type TEXT NOT NULL,
  position REAL NOT NULL,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX forge_section_key ON forge_section (studio_id, key) WHERE deleted = 0;
CREATE TABLE forge_page (
  id TEXT PRIMARY KEY,
  studio_id TEXT NOT NULL REFERENCES studio (id),
  section_key TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  body TEXT NOT NULL DEFAULT '',
  day TEXT,
  template INTEGER NOT NULL DEFAULT 0,
  source_path TEXT,
  source_hash TEXT,
  import_batch TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  retired INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX forge_page_title ON forge_page (studio_id, lower(title)) WHERE retired = 0;
CREATE INDEX forge_page_studio ON forge_page (studio_id, section_key) WHERE retired = 0;
`
  },
  {
    // Athena quotes: themed collections with emoji, memberships (a quote can be in several),
    // and per-quote state (Favourite star, Cockpit mode, source details). A quote's id is its
    // Quotation item id or its saved highlight's note id. Earlier Cockpit opt-ins become Always include.
    version: 9,
    sql: `
CREATE TABLE quote_collection (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '',
  position REAL NOT NULL,
  cockpit INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE quote_member (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL REFERENCES quote_collection (id),
  quote_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX quote_member_quote ON quote_member (quote_id) WHERE deleted = 0;
CREATE TABLE quote_meta (
  quote_id TEXT PRIMARY KEY,
  favourite INTEGER NOT NULL DEFAULT 0,
  cockpit TEXT NOT NULL DEFAULT 'follow' CHECK (cockpit IN ('follow', 'always', 'exclude')),
  source_title TEXT NOT NULL DEFAULT '',
  locator TEXT NOT NULL DEFAULT '',
  source_item_id TEXT,
  updated_at INTEGER NOT NULL
);
INSERT INTO quote_meta (quote_id, cockpit, updated_at) SELECT id, 'always', updated_at FROM athena_item WHERE in_cockpit = 1 AND deleted = 0;
INSERT OR IGNORE INTO quote_meta (quote_id, cockpit, updated_at) SELECT id, 'always', updated_at FROM athena_note WHERE in_cockpit = 1 AND in_quotes = 1 AND deleted = 0;
`
  },
  {
    // Observatory history. Academy: one dated observation of each subject's topics per calendar
    // day (the Sheet keeps only the latest review, so history can only start from now; device-only,
    // like the snapshot it comes from). Athena: a dated row whenever an item's progress or status
    // changes, so reading progress and finishes can be shown by date.
    version: 10,
    sql: `
CREATE TABLE academy_history (
  subject TEXT NOT NULL,
  observed_on TEXT NOT NULL,
  fetched_at INTEGER NOT NULL,
  topics TEXT NOT NULL,
  PRIMARY KEY (subject, observed_on)
);
CREATE TABLE athena_progress (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  observed_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  unit TEXT,
  value REAL,
  total REAL
);
CREATE INDEX athena_progress_item ON athena_progress (item_id, observed_at);
`
  },
  {
    // Mission Control (design/screens/mission-control.md): goals and their ordered milestones
    // (each with a JSON source: Academy coverage, Sanctuary time, a Forge criterion or measure),
    // weekly intentions and the daily top three.
    version: 11,
    sql: `
CREATE TABLE mc_goal (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  horizon TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE mc_milestone (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES mc_goal (id),
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX mc_milestone_goal ON mc_milestone (goal_id, position);
CREATE TABLE mc_intention (
  id TEXT PRIMARY KEY,
  week TEXT NOT NULL,
  milestone_id TEXT,
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX mc_intention_week ON mc_intention (week);
CREATE TABLE mc_priority (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  origin TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  deferred_to TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX mc_priority_day ON mc_priority (day);
`
  },
  {
    // Academy review events (review 2026-12): a review Euly saw happen, at the instant it saw it.
    // Durable: later edits to the Sheet's dates never remove or move one. Weekly topic quests count these.
    version: 12,
    sql: `
CREATE TABLE academy_review (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  reviewed_on TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX academy_review_at ON academy_review (at);
`
  },
  {
    // Ascension (design/screens/ascension.md): attributes and versioned mappings. A mapping row is
    // one version, effective from its instant; attributed units are derived, never stored or synced.
    version: 13,
    sql: `
CREATE TABLE asc_attribute (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  retired INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE asc_mapping (
  id TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  scope TEXT,
  shares TEXT NOT NULL,
  effective_from INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX asc_mapping_source ON asc_mapping (family, scope, effective_from);
`
  },
  {
    // Chronos (design/screens/chronos.md): local plan blocks (an intention until the timer records
    // it), optionally published to Google Calendar after a confirmed preview, and the sessions Dan
    // linked to them. timing and remote are JSON.
    version: 14,
    sql: `
CREATE TABLE chronos_block (
  id TEXT PRIMARY KEY,
  activity_id TEXT,
  title TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '{}',
  intention_id TEXT,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  timing TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  remote TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX chronos_block_start ON chronos_block (start_at);
CREATE TABLE chronos_link (
  session_id TEXT PRIMARY KEY,
  block_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX chronos_link_block ON chronos_link (block_id);
`
  },
  {
    // Rhythm (design/screens/rhythm.md): routines saved as dated plans (an edit applies from its
    // effective learning day forward), Dan's check-ins, sleep and wake entries, and rest days.
    version: 15,
    sql: `
CREATE TABLE rhythm_plan (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  effective_from TEXT NOT NULL,
  name TEXT NOT NULL,
  part TEXT NOT NULL,
  weekdays TEXT NOT NULL,
  steps TEXT NOT NULL,
  retired INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX rhythm_plan_routine ON rhythm_plan (routine_id, effective_from);
CREATE TABLE rhythm_check (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  step_key TEXT NOT NULL,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX rhythm_check_day ON rhythm_check (day);
CREATE TABLE rhythm_sleep (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX rhythm_sleep_at ON rhythm_sleep (at);
CREATE TABLE rhythm_rest (
  day TEXT PRIMARY KEY,
  rest INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
`
  },
  {
    // Bushido (design/screens/bushido.md): principles, commitments and reflections in Dan's words.
    // history and ref are JSON. Nothing here feeds XP, quests, streaks or Ascension.
    version: 16,
    sql: `
CREATE TABLE bushido_principle (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sentence TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE bushido_commitment (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  principle_id TEXT,
  review_on TEXT,
  ref TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  history TEXT NOT NULL DEFAULT '[]',
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE bushido_reflection (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  written_on TEXT NOT NULL,
  commitment_id TEXT,
  principle_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX bushido_reflection_on ON bushido_reflection (written_on);
`
  },
  {
    // Images pasted, dropped or imported into studio pages. Kept inside the database so backups
    // and restores carry them with no extra step; pages refer to them by name (![[name.png]]).
    version: 17,
    sql: `
CREATE TABLE media (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  bytes BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX media_name ON media (name COLLATE NOCASE);
`
  },
  {
    // Athlete: repeatable tests and their dated results, plus dated recovery entries. Profile,
    // current programme and the tactics board are small JSON values in meta (athlete.*).
    version: 18,
    sql: `
CREATE TABLE athlete_test (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  out_of REAL,
  better TEXT NOT NULL,
  protocol TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE athlete_result (
  id TEXT PRIMARY KEY,
  test_id TEXT NOT NULL REFERENCES athlete_test(id),
  on_date TEXT NOT NULL,
  value REAL NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX athlete_result_test ON athlete_result (test_id, on_date);
CREATE TABLE athlete_recovery (
  id TEXT PRIMARY KEY,
  on_date TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX athlete_recovery_on ON athlete_recovery (on_date);
`
  },
  {
    // Cortex: a vault of linked notes, separate from Forge studios. A note made from an Inbox capture
    // remembers it (from_capture) and the capture is marked triaged.
    version: 19,
    sql: `
CREATE TABLE cortex_note (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  aliases TEXT NOT NULL DEFAULT '[]',
  from_capture TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  retired INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX cortex_note_title ON cortex_note (lower(title)) WHERE retired = 0;
`
  }
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]!.version;
