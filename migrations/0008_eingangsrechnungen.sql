-- Eingangsrechnungen (Rechnungen an uns: Material, Subunternehmer, Entsorgung …).
-- Ausgangsrechnungen bleiben im Projekt (jobs.data.invoices).
-- Wird zusätzlich beim ersten Aufruf von /api/finanzen automatisch angelegt.

CREATE TABLE IF NOT EXISTS bills (
  id          TEXT    PRIMARY KEY,
  job_id      TEXT,                            -- zugeordnetes Projekt (optional)
  data        TEXT    NOT NULL,                -- JSON: lieferant, nr, datum, faellig, netto, ust, brutto, kategorie, titel, status, bezahltAm, docId, notiz, pruefen
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_by  TEXT,
  deleted     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS bills_job ON bills (deleted, job_id);
