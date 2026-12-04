import type { Env } from "../lib/auth";
import { notify } from "./notify";

/* Sekretariat (Ben): Bericht je Lauf speichern und für die Übersicht anzeigen. */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };

export const onCreate = async ({ request, env }: Ctx) => {
  const text = await request.text();
  if (text.length > 100_000) return Response.json({ error: "Zu groß" }, { status: 413 });
  let b: Record<string, unknown>;
  try { b = JSON.parse(text); } catch { return Response.json({ error: "Ungültig" }, { status: 400 }); }
  const s = (v: unknown, max = 4000) => (v == null ? "" : String(v).slice(0, max));
  const n = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 40).map((x) => s(x, 400)) : []);
  const data = {
    slot: s(b.slot, 20), briefing: s(b.briefing, 4000),
    anruf: s(b.anruf, 300), anruf_dauer_sek: n(b.anruf_dauer_sek),
    mails_gelesen: n(b.mails_gelesen), entwuerfe: n(b.entwuerfe), neue_todos: n(b.neue_todos), termine: n(b.termine),
    erledigt: list(b.erledigt), offen: list(b.offen), probleme: list(b.probleme),
  };
  await env.DB.batch([
    env.DB.prepare("INSERT INTO runs (data) VALUES (?1)").bind(JSON.stringify(data)),
    env.DB.prepare("DELETE FROM runs WHERE id NOT IN (SELECT id FROM runs ORDER BY id DESC LIMIT 200)"),
  ]);
  const parts = [data.entwuerfe ? `${data.entwuerfe} Entwürfe` : "", data.neue_todos ? `${data.neue_todos} neue Aufgaben` : "", data.termine ? `${data.termine} Termine` : "", data.probleme.length ? `${data.probleme.length} Probleme` : ""].filter(Boolean);
  await notify(env, [{ uid: "jonas", kind: "ben", actor: "ben", text: `Ben-Bericht${data.slot ? " " + data.slot : ""}: ${parts.join(", ") || "nichts Neues"}`, link: "/#sekretariat" }]);
  return Response.json({ ok: true });
};

/* Ben-Berichte sind nur für Jonas (und Ben selbst) sichtbar. */
const SEES_REPORTS = new Set(["jonas", "ben", "lokal"]);
export const onList = async ({ env, data }: Ctx) => {
  if (!SEES_REPORTS.has(data.uid)) return Response.json({ error: "Nur für Jonas", laeufe: [] }, { status: 403 });
  const { results } = await env.DB.prepare("SELECT id, at, data FROM runs ORDER BY id DESC LIMIT 10").all<{ id: number; at: string; data: string }>();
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
