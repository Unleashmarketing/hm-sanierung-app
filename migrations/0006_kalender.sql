-- Kalender: Termine aus persönlichen Kalendern (z. B. Jonas' Google-Kalender, von Ben synchronisiert).
-- Sichtbar nur für die Person, der der Kalender gehört (owner).

CREATE TABLE IF NOT EXISTS calendar_events (
  id          TEXT    NOT NULL,                 -- ID aus dem Quellkalender
  owner       TEXT    NOT NULL,                 -- uid, z. B. "jonas"
  title       TEXT    NOT NULL,
  start       TEXT    NOT NULL,                 -- JJJJ-MM-TT oder JJJJ-MM-TTTHH:MM (Ortszeit Berlin)
  end         TEXT,
  all_day     INTEGER NOT NULL DEFAULT 0,
  location    TEXT,
  synced_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (owner, id)
);
CREATE INDEX IF NOT EXISTS calendar_events_range ON calendar_events (owner, start);
