import type { Env } from "../lib/auth";
import { notify } from "./notify";

/* Sekretariat (Ben): Bericht je Lauf speichern und für die Übersicht anzeigen. */
/* Arten von Meldungen im Bericht (steuern Farbe und Beschriftung auf der Übersicht). */
const ARTEN = new Set(["dringend", "anfrage", "frist", "termin", "entwurf", "projekt", "kommentar", "info"]);
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };

export const onCreate = async ({ request, env }: Ctx) => {
  const text = await request.text();
  if (text.length > 100_000) return Response.json({ error: "Zu groß" }, { status: 413 });
  let b: Record<string, unknown>;
  try { b = JSON.parse(text); } catch { return Response.json({ error: "Ungültig" }, { status: 400 }); }
  const s = (v: unknown, max = 4000) => (v == null ? "" : String(v).slice(0, max));
  const n = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 40).map((x) => s(x, 400)) : []);
  const objs = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max).map((x) => (x && typeof x === "object" ? x : { text: x, titel: x }) as Record<string, unknown>) : []);
  // Nur Links innerhalb des Hubs
  const link = (v: unknown) => { const l = s(v, 300); return /^\/(?![\/\\])/.test(l) ? l : ""; };
  const data = {
    slot: s(b.slot, 20), zusammenfassung: s(b.zusammenfassung, 600), briefing: s(b.briefing, 4000),
    meldungen: objs(b.meldungen, 12).map((m) => ({ art: ARTEN.has(String(m.art)) ? String(m.art) : "info", titel: s(m.titel, 160), text: m.titel === m.text ? "" : s(m.text, 500), neu: m.neu === true, link: link(m.link) })).filter((m) => m.titel || m.text),
    fragen: objs(b.fragen, 10).map((f) => ({ text: s(f.text, 400), link: link(f.link) })).filter((f) => f.text),
    top_aufgaben: objs(b.top_aufgaben, 5).map((a) => ({ id: s(a.id, 60), titel: s(a.titel, 200), due: /^\d{4}-\d{2}-\d{2}$/.test(String(a.due)) ? String(a.due) : "" })).filter((a) => a.titel),
    ueberfaellig: n(b.ueberfaellig),
    mails_gelesen: n(b.mails_gelesen), entwuerfe: n(b.entwuerfe), neue_todos: n(b.neue_todos), termine: n(b.termine),
    erledigt: list(b.erledigt), offen: list(b.offen), probleme: list(b.probleme),
  };
  await env.DB.batch([
    env.DB.prepare("INSERT INTO runs (data) VALUES (?1)").bind(JSON.stringify(data)),
    env.DB.prepare("DELETE FROM runs WHERE id NOT IN (SELECT id FROM runs ORDER BY id DESC LIMIT 200)"),
  ]);
  const neu = data.meldungen.filter((m) => m.neu).length;
  const parts = [neu ? `${neu} neue ${neu === 1 ? "Meldung" : "Meldungen"}` : "", data.fragen.length ? `${data.fragen.length} ${data.fragen.length === 1 ? "Frage" : "Fragen"} an dich` : "", data.entwuerfe ? `${data.entwuerfe} Entwürfe` : "", data.neue_todos ? `${data.neue_todos} neue Aufgaben` : "", data.termine ? `${data.termine} Termine` : "", data.probleme.length ? `${data.probleme.length} Probleme` : ""].filter(Boolean);
  await notify(env, [{ uid: "jonas", kind: "ben", actor: "ben", text: `Ben-Bericht${data.slot ? " " + data.slot : ""}: ${parts.join(", ") || "nichts Neues"}`, link: "/#sekretariat" }]);
  return Response.json({ ok: true });
};

/* Ben-Berichte sind nur für Jonas (und Ben selbst) sichtbar. */
export const SEES_REPORTS = new Set(["jonas", "ben", "lokal"]);
export const onList = async ({ env, data }: Ctx) => {
  if (!SEES_REPORTS.has(data.uid)) return Response.json({ error: "Nur für Jonas", laeufe: [] }, { status: 403 });
  const { results } = await env.DB.prepare("SELECT id, at, data FROM runs ORDER BY id DESC LIMIT 20").all<{ id: number; at: string; data: string }>();
  return Response.json({ laeufe: results.map((r) => ({ id: r.id, at: r.at + "Z", ...JSON.parse(r.data) })) });
};

/* Bens Merkzettel (nur Ben): z. B. welche Pocket-Aufnahmen schon verarbeitet sind.
   GET liefert das gespeicherte JSON, PUT ersetzt es (max. 50 KB). */
export const onMerkerGet = async ({ env, data }: Ctx) => {
  if (data.uid !== "ben" && data.uid !== "lokal") return Response.json({ error: "Nur für Ben" }, { status: 403 });
  const r = await env.DB.prepare("SELECT v FROM meta WHERE k = 'ben_merker'").first<{ v: string }>();
  return Response.json(r ? JSON.parse(r.v) : {});
};
export const onMerkerPut = async ({ request, env, data }: Ctx) => {
  if (data.uid !== "ben" && data.uid !== "lokal") return Response.json({ error: "Nur für Ben" }, { status: 403 });
  const txt = await request.text();
  if (txt.length > 50000) return Response.json({ error: "Zu groß (max. 50 KB)" }, { status: 413 });
  try { JSON.parse(txt); } catch { return Response.json({ error: "Kein gültiges JSON" }, { status: 400 }); }
  await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('ben_merker', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(txt).run();
  return Response.json({ ok: true });
};
