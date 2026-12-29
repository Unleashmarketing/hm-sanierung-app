import type { Env } from "../lib/auth";

/* Live-Aktualisierung: GET /api/stand liefert einen Fingerabdruck aller Daten und die laufende Version.
   Die Seiten fragen alle paar Sekunden nach; ändert sich der Stand (z. B. weil Ben oder ein Kollege etwas
   geändert hat), laden sie ihre Daten neu. Ändert sich die Version, gibt es eine neue App-Version. */
const PARTS = [
  "SELECT 't' AS k, COUNT(*) AS n, MAX(updated_at) AS m FROM todos",
  "SELECT 'j', COUNT(*), MAX(updated_at) FROM jobs",
  "SELECT 'o', COUNT(*), MAX(updated_at) FROM offers",
  "SELECT 'k', COUNT(*), MAX(updated_at) FROM customers",
  "SELECT 'c', COUNT(*), MAX(created_at) FROM todo_comments",
  "SELECT 'd', COUNT(*), MAX(created_at) FROM documents",
  "SELECT 'r', COUNT(*), MAX(at) FROM runs",
  "SELECT 'e', COUNT(*), MAX(synced_at) FROM calendar_events",
  "SELECT 's', COUNT(*), MAX(updated_at) FROM settings",
  "SELECT 'sp', 1, json_extract(v, '$.at') FROM meta WHERE k = 'board_spalten'",
  "SELECT 'b', COUNT(*), MAX(updated_at) FROM bills",
];

export const onGet = async ({ env }: { env: Env & { CF_VERSION_METADATA?: { id?: string } } }) => {
  let stand = "";
  for (const sql of PARTS) {
    // Jede Tabelle einzeln, damit eine fehlende Spalte/Tabelle nicht alles kippt
    try {
      const r = await env.DB.prepare(sql).first<{ k: string; n: number; m: string | null }>();
      if (r) stand += Object.values(r).join("|") + ";";
    } catch { /* ignorieren */ }
  }
  return Response.json(
    { stand, version: env.CF_VERSION_METADATA?.id || "" },
    { headers: { "cache-control": "no-store" } },
  );
};
