-- HM Sanierungs-Hub · Datenbank (Cloudflare D1)

-- Firmendaten, Preise und eigene Kategorien (genau eine Zeile)
CREATE TABLE IF NOT EXISTS settings (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  data        TEXT    NOT NULL DEFAULT '{}',
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_by  TEXT
);
INSERT OR IGNORE INTO settings (id, data) VALUES (1, '{}');

-- Ein Datensatz je Angebot (Entrümpelung oder Bad).
-- Gelöschte Angebote bleiben als Archiv erhalten (deleted = 1).
CREATE TABLE IF NOT EXISTS offers (
  key         TEXT    PRIMARY KEY,          -- "<Angebotsnummer>|<typ>", wie im Tool
  data        TEXT    NOT NULL,             -- komplettes Angebot als JSON
  sort        REAL    NOT NULL,             -- Reihenfolge in der Liste (kleiner = weiter oben)
  deleted     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_by  TEXT
);
CREATE INDEX IF NOT EXISTS offers_list ON offers (deleted, sort);

-- Zähler und sonstige Werte (z. B. letzte Angebotsnummer)
CREATE TABLE IF NOT EXISTS meta (
  k  TEXT PRIMARY KEY,
  v  TEXT NOT NULL
);
INSERT OR IGNORE INTO meta (k, v) VALUES ('lastId', '100');
