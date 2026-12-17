CREATE TABLE IF NOT EXISTS favorites (
  owner TEXT NOT NULL,
  id TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  board TEXT NOT NULL DEFAULT '',
  growth REAL NOT NULL DEFAULT 0,
  rate REAL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (owner, id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_owner_saved ON favorites(owner, saved_at DESC);
