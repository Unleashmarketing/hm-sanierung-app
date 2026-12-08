import type { Env } from "../lib/auth";
import { listJobs, COLUMN_LABELS } from "./jobs";

/* Hub-Kalender: Projekte als Blocker (Zeitraum start–end) für alle,
   dazu persönliche Termine (calendar_events) nur für die Person, der sie gehören. */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };

const day = (v: unknown) => { const m = String(v ?? "").match(/^\d{4}-\d{2}-\d{2}/); return m ? m[0] : null; };
const stamp = (v: unknown) => { const m = String(v ?? "").match(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?/); return m ? m[0] : null; };

export const onGet = async ({ request, env, data }: Ctx) => {
  const u = new URL(request.url);
  const from = day(u.searchParams.get("from")) || "0000-01-01";
  const to = day(u.searchParams.get("to")) || "9999-12-31";
  const projekte = (await listJobs(env))
    .filter((j) => !!j.start)
    .filter((j) => (j.start as string) <= to && ((j.end || j.start) as string) >= from)
    .map((j) => ({ id: j.id, title: j.title, customer: j.customer || "", address: j.address || "", status: j.status, spalte: COLUMN_LABELS[j.status] || j.status, start: j.start, end: j.end || j.start }));
  const { results } = await env.DB.prepare(
    "SELECT id, title, start, end, all_day, location, synced_at FROM calendar_events WHERE owner = ?1 AND substr(start, 1, 10) <= ?3 AND substr(COALESCE(end, start), 1, 10) >= ?2 ORDER BY start"
  ).bind(data.uid, from, to).all<{ id: string; title: string; start: string; end: string | null; all_day: number; location: string | null; synced_at: string }>();
  const stand = results.reduce((m, r) => (r.synced_at > m ? r.synced_at : m), "");
  return Response.json({ projekte, termine: results.map(({ synced_at, ...r }) => ({ ...r, all_day: !!r.all_day, kategorie: r.id.startsWith(SONST) ? "sonstige" : "eigene" })), termine_stand: stand ? stand + "Z" : null });
};

/* „Sonstige Termine“ (z. B. aus Dungs Google-Kalender, in Jonas' Hub-Kalender gespiegelt) werden
   über ein Präfix in der ID markiert – so braucht es keine neue Spalte. */
const SONST = "sonst:";

/* Nur Ben: Termine eines Kalenders für einen Zeitraum ersetzen.
   Body: { owner: "jonas", from: "JJJJ-MM-TT", to: "JJJJ-MM-TT", events: [{ id, title, start, end, all_day, location, kategorie? }] }
   kategorie "sonstige" markiert einen Termin als „Sonstiger Termin“ (anders dargestellt als die eigenen). */
export const onSync = async ({ request, env, data }: Ctx) => {
  if (data.uid !== "ben") return Response.json({ error: "Nur für Ben" }, { status: 403 });
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const owner = String(b?.owner || "").trim().toLowerCase();
  const from = day(b?.from), to = day(b?.to);
  if (!owner || !from || !to || !Array.isArray(b?.events)) return Response.json({ error: "owner, from, to, events nötig" }, { status: 400 });
  const evs = (b!.events as Record<string, unknown>[]).slice(0, 1000).map((e, i) => {
    const raw = String(e.id || "e" + i);
    const id = e.kategorie === "sonstige" && !raw.startsWith(SONST) ? SONST + raw : raw;
    return {
    id: id.slice(0, 200), title: String(e.title || "Termin").slice(0, 300),
    start: stamp(e.start), end: stamp(e.end), all_day: e.all_day ? 1 : 0, location: e.location ? String(e.location).slice(0, 300) : null,
  }; }).filter((e) => e.start);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM calendar_events WHERE owner = ?1 AND substr(start, 1, 10) >= ?2 AND substr(start, 1, 10) <= ?3").bind(owner, from, to),
    ...evs.map((e) => env.DB.prepare("INSERT OR REPLACE INTO calendar_events (id, owner, title, start, end, all_day, location, synced_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, datetime('now'))")
      .bind(e.id, owner, e.title, e.start, e.end, e.all_day, e.location)),
  ]);
  return Response.json({ ok: true, termine: evs.length });
};
