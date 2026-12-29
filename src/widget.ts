import { widgetToken, type Env } from "../lib/auth";
import { listJobs } from "./jobs";
import { SEES_REPORTS } from "./runs";
import { listTodos, onUpdate, type Todo } from "./todos";

/* Kurzüberblick "Heute": eine Antwort für die Handy-Startseite und das Widget auf dem Home-Bildschirm.
   Zusammenfassung (Jonas: Bens letzter Bericht, alle anderen: aus Aufgaben und Projekten), wichtigste Aufgaben, Termine. */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };

const berlin = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const PRIO: Record<string, number> = { Hoch: 0, Mittel: 1, Niedrig: 2 };

/* Überfällig, heute, später, ohne Datum; darin nach Priorität, dann Datum */
export function sortTodos<T extends Pick<Todo, "due" | "priority">>(list: T[], heute: string): T[] {
  const g = (t: T) => (!t.due ? 3 : t.due < heute ? 0 : t.due === heute ? 1 : 2);
  return [...list].sort((a, b) => g(a) - g(b) || (PRIO[a.priority] ?? 1) - (PRIO[b.priority] ?? 1) || String(a.due || "").localeCompare(String(b.due || "")));
}

/* Alte Berichte haben nur Fließtext: ohne NACHFRAGEN-Liste, gekürzt am Satzende */
export function kurz(text: string, max = 280): string {
  const t = text.split(/\n*NACHFRAGEN/)[0].replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return end > max * 0.4 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(" ")) + " …";
}

const zahl = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`;

export const onGet = async ({ env, data }: Ctx) => {
  const heute = berlin();
  const [alle, jobs, ev, runs] = await Promise.all([
    listTodos(env, { scope: data.uid }),
    listJobs(env),
    env.DB.prepare("SELECT id, title, start, all_day, location FROM calendar_events WHERE owner = ?1 AND substr(start, 1, 10) = ?2 ORDER BY all_day DESC, start").bind(data.uid, heute)
      .all<{ id: string; title: string; start: string; all_day: number; location: string | null }>(),
    SEES_REPORTS.has(data.uid)
      ? env.DB.prepare("SELECT id, at, data FROM runs ORDER BY id DESC LIMIT 20").all<{ id: number; at: string; data: string }>()
      : null,
  ]);
  const offen = sortTodos(alle.filter((t) => t.status !== "Erledigt"), heute);
  const ueberfaellig = offen.filter((t) => t.due && t.due < heute).length;
  const faellig = offen.filter((t) => t.due === heute).length;
  const projekte = jobs.filter((j) => j.art === "laufend" && j.start && j.start <= heute && (j.end || j.start) >= heute);

  let text = "", at = "", fragen = 0, vonBen = false;
  const berichte = (runs?.results ?? []).map((r) => ({ at: r.at.replace(" ", "T") + "Z", ...(JSON.parse(r.data) as { slot?: string; zusammenfassung?: string; briefing?: string; fragen?: unknown[] }) }));
  const b = berichte.find((r) => !/^Pocket/.test(r.slot || "")) ?? berichte[0]; // der letzte volle Bericht
  if (b) { text = b.zusammenfassung || kurz(b.briefing || ""); at = b.at; fragen = b.fragen?.length ?? 0; vonBen = !!text; }
  if (!text) {
    const a = ueberfaellig || faellig
      ? `Heute ${faellig === 1 ? "ist" : "sind"} ${faellig ? zahl(faellig, "Aufgabe", "Aufgaben") : "keine Aufgaben"} fällig${ueberfaellig ? `, ${zahl(ueberfaellig, "ist", "sind")} überfällig` : ""}.`
      : offen.length ? "Heute ist nichts fällig." : "Keine offenen Aufgaben.";
    text = a + (projekte.length ? ` Auf der Baustelle: ${projekte.slice(0, 3).map((j) => j.title).join(", ")}.` : "");
  }
  return Response.json({
    name: data.user, heute, zusammenfassung: text, bericht_at: vonBen ? at : null, von_ben: vonBen, fragen,
    zahlen: { ueberfaellig, heute: faellig, offen: offen.length },
    aufgaben: offen.slice(0, 8).map((t) => ({ id: t.id, titel: t.title, due: t.due, prio: t.priority, projekt: t.job_title })),
    termine: ev.results.map((e) => ({ titel: e.title, zeit: e.all_day || e.start.length <= 10 ? "" : e.start.slice(11, 16), ort: e.location })),
    projekte: projekte.map((j) => ({ id: j.id, titel: j.title })),
  });
};

/* Aufgabe aus dem Widget abhaken: { id }. Nur offene Aufgaben aus der eigenen Liste, nur auf "Erledigt".
   Läuft über todos.onUpdate, damit der Absender wie im Hub benachrichtigt wird. */
export const onHaken = async (ctx: Ctx) => {
  const { request, env, data } = ctx;
  const id = String(((await request.json().catch(() => null)) as { id?: unknown } | null)?.id ?? "");
  const t = id ? await env.DB.prepare(
    "SELECT status FROM todos t WHERE t.id = ?1 AND t.deleted = 0 AND (t.assignee = ?2 OR EXISTS (SELECT 1 FROM todo_members m WHERE m.todo_id = t.id AND m.uid = ?2))"
  ).bind(id, data.uid).first<{ status: string }>() : null;
  if (!t) return Response.json({ error: "Aufgabe nicht in deiner Liste" }, { status: 404 });
  if (t.status === "Erledigt") return Response.json({ ok: true, schon: true });
  return onUpdate({ ...ctx, params: { id }, request: new Request(request.url, { method: "PATCH", body: JSON.stringify({ status: "Erledigt" }) }) });
};

/* Persönlicher Widget-Schlüssel (nur mit Anmeldung im Hub, nicht für Ben) */
const schluessel = (renew: boolean) => async ({ env, data }: Ctx) => {
  if (data.uid === "ben") return Response.json({ error: "Nicht für Ben" }, { status: 403 });
  return Response.json({ schluessel: await widgetToken(env, data.uid, renew) });
};
export const onKey = schluessel(false);
export const onNewKey = schluessel(true);
