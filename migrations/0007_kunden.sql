-- Kundenverwaltung und Beteiligte an Aufgaben (@-Erwähnungen)

CREATE TABLE IF NOT EXISTS customers (
  id          TEXT    PRIMARY KEY,
  name_key    TEXT    NOT NULL,                    -- Name klein geschrieben, zum Wiederfinden
  data        TEXT    NOT NULL,                    -- JSON: name, contact, phone, email, address, notes
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_by  TEXT,
  deleted     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS customers_key ON customers (deleted, name_key);

CREATE TABLE IF NOT EXISTS todo_members (
  todo_id     TEXT    NOT NULL,
  uid         TEXT    NOT NULL,
  added_by    TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (todo_id, uid)
);
CREATE INDEX IF NOT EXISTS todo_members_uid ON todo_members (uid);
