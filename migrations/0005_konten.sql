-- Konten (Name beim Login, Groß-/Kleinschreibung egal), Aufgaben mit "von wem für wen", Kommentare zu Aufgaben

CREATE TABLE IF NOT EXISTS users (
  uid         TEXT    PRIMARY KEY,                 -- Name klein geschrieben, z. B. "anabell"
  name        TEXT    NOT NULL,                    -- Anzeigename, z. B. "Anabell"
  system      INTEGER NOT NULL DEFAULT 0,          -- 1 = kein Login-Konto (Ben)
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  last_seen   TEXT
);
INSERT OR IGNORE INTO users (uid, name, system) VALUES ('ben', 'Ben', 1);
INSERT OR IGNORE INTO users (uid, name) VALUES ('jonas', 'Jonas');

ALTER TABLE todos ADD COLUMN assignee TEXT;
ALTER TABLE todos ADD COLUMN created_by TEXT;
UPDATE todos SET assignee = 'jonas' WHERE assignee IS NULL;
UPDATE todos SET created_by = CASE WHEN updated_by = 'Umzug aus Sheet' OR updated_by = 'Ben' THEN 'ben' ELSE 'jonas' END WHERE created_by IS NULL;
CREATE INDEX IF NOT EXISTS todos_assignee ON todos (deleted, assignee, status);

CREATE TABLE IF NOT EXISTS todo_comments (
  id          TEXT    PRIMARY KEY,
  todo_id     TEXT    NOT NULL,
  author      TEXT    NOT NULL,                    -- uid
  text        TEXT    NOT NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  deleted     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS todo_comments_todo ON todo_comments (todo_id, deleted, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id          TEXT    PRIMARY KEY,
  uid         TEXT    NOT NULL,                    -- Empfänger
  kind        TEXT    NOT NULL,                    -- aufgabe | kommentar | erledigt | auftrag | ben
  text        TEXT    NOT NULL,
  link        TEXT,
  actor       TEXT,                                -- uid von wem
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  read_at     TEXT
);
CREATE INDEX IF NOT EXISTS notifications_uid ON notifications (uid, read_at, created_at);
