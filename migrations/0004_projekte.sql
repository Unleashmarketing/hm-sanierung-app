-- Aufgaben (To-dos), Aufträge (Projekte-Board), Dokumente und Sekretariats-Läufe

CREATE TABLE IF NOT EXISTS todos (
  id          TEXT    PRIMARY KEY,
  title       TEXT    NOT NULL,
  due         TEXT,                       -- JJJJ-MM-TT
  status      TEXT    NOT NULL DEFAULT 'Offen',   -- Offen | In Arbeit | Wartet | Erledigt
  priority    TEXT    NOT NULL DEFAULT 'Mittel',  -- Hoch | Mittel | Niedrig
  contact     TEXT,
  source      TEXT    NOT NULL DEFAULT 'Manuell', -- E-Mail | Kalender | Anruf | Manuell
  note        TEXT,
  job_id      TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_by  TEXT,
  deleted     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS todos_list ON todos (deleted, status, due);

CREATE TABLE IF NOT EXISTS jobs (
  id          TEXT    PRIMARY KEY,
  status      TEXT    NOT NULL DEFAULT 'anfrage', -- anfrage | besichtigung | angebot | arbeit | abrechnung | erledigt
  sort        REAL    NOT NULL DEFAULT 0,
  data        TEXT    NOT NULL,               -- Titel, Kunde, Kontakt, Adresse, Notizen, Angebote, Rechnungen
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_by  TEXT,
  deleted     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS jobs_board ON jobs (deleted, status, sort);

CREATE TABLE IF NOT EXISTS documents (
  id          TEXT    PRIMARY KEY,
  job_id      TEXT    NOT NULL,
  name        TEXT    NOT NULL,
  mime        TEXT,
  size        INTEGER,
  kind        TEXT    NOT NULL DEFAULT 'dokument', -- dokument | rechnung | foto
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  created_by  TEXT,
  deleted     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS documents_job ON documents (job_id, deleted);

CREATE TABLE IF NOT EXISTS runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          TEXT    NOT NULL DEFAULT (datetime('now')),
  data        TEXT    NOT NULL
);
