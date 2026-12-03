-- Gespeicherte Produktkataloge (Bemusterungen) aus dem Produktkatalog
CREATE TABLE IF NOT EXISTS kataloge (
  id          TEXT    PRIMARY KEY,
  data        TEXT    NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_by  TEXT
);
