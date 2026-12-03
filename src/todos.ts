import type { Env } from "../lib/auth";

/* Aufgaben (To-dos) – Hub und Ben teilen sich diese Liste. */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string } };

export const STATUS = ["Offen", "In Arbeit", "Wartet", "Erledigt"];
export const PRIO = ["Hoch", "Mittel", "Niedrig"];
export const SOURCES = ["E-Mail", "Kalender", "Anruf", "Manuell", "Assistent"];

const newId = () => "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const str = (v: unknown, max = 500) => (v == null ? null : String(v).trim().slice(0, max) || null);

/* Datum als JJJJ-MM-TT; akzeptiert auch TT.MM.JJJJ */
export function normDate(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

type Todo = { id: string; title: string; due: string | null; status: string; priority: string; contact: string | null; source: string; note: string | null; job_id: string | null; created_at: string; updated_at: string; updated_by: string | null };

export async function listTodos(env: Env, opts: { all?: boolean; jobId?: string } = {}): Promise<Todo[]> {
  let sql = "SELECT id, title, due, status, priority, contact, source, note, job_id, created_at, updated_at, updated_by FROM todos WHERE deleted = 0";
  const binds: string[] = [];
  if (!opts.all) sql += " AND (status != 'Erledigt' OR updated_at > datetime('now', '-14 days'))";
  if (opts.jobId) { sql += " AND job_id = ?1"; binds.push(opts.jobId); }
  sql += " ORDER BY CASE status WHEN 'Erledigt' THEN 1 ELSE 0 END, CASE WHEN due IS NULL THEN 1 ELSE 0 END, due, CASE priority WHEN 'Hoch' THEN 0 WHEN 'Mittel' THEN 1 ELSE 2 END, created_at";
  const { results } = await env.DB.prepare(sql).bind(...binds).all<Todo>();
  return results;
}

export const onList = async ({ request, env }: Ctx) => {
  const u = new URL(request.url);
  return Response.json({ todos: await listTodos(env, { all: u.searchParams.get("alle") === "1", jobId: u.searchParams.get("auftrag") || undefined }) });
};

function fields(b: Record<string, unknown>, partial: boolean) {
  const out: Record<string, string | null> = {};
  if (!partial || "title" in b) { const t = str(b.title, 300); if (!t) throw new Error("title fehlt"); out.title = t; }
  if ("due" in b) out.due = normDate(b.due);
  if ("status" in b) { if (!STATUS.includes(String(b.status))) throw new Error("status: " + STATUS.join(", ")); out.status = String(b.status); }
  if ("priority" in b) { if (!PRIO.includes(String(b.priority))) throw new Error("priority: " + PRIO.join(", ")); out.priority = String(b.priority); }
  if ("contact" in b) out.contact = str(b.contact, 200);
  if ("source" in b) out.source = SOURCES.includes(String(b.source)) ? String(b.source) : "Manuell";
  if ("note" in b) out.note = str(b.note, 4000);
  if ("job_id" in b) out.job_id = str(b.job_id, 80);
  return out;
}

export const onCreate = async ({ request, env, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ error: "Ungültig" }, { status: 400 });
  let f;
  try { f = fields(b, false); } catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
  const id = newId();
  await env.DB.prepare("INSERT INTO todos (id, title, due, status, priority, contact, source, note, job_id, updated_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)")
    .bind(id, f.title, f.due ?? null, f.status ?? "Offen", f.priority ?? "Mittel", f.contact ?? null, f.source ?? (data.user === "Ben" ? "E-Mail" : "Manuell"), f.note ?? null, f.job_id ?? null, data.user).run();
  return Response.json({ ok: true, id });
};

export const onUpdate = async ({ request, env, params, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ error: "Ungültig" }, { status: 400 });
  let f;
  try { f = fields(b, true); } catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
  const keys = Object.keys(f);
  if (!keys.length) return Response.json({ error: "Nichts zu ändern" }, { status: 400 });
  const sets = keys.map((k, i) => `${k} = ?${i + 1}`).join(", ");
  const r = await env.DB.prepare(`UPDATE todos SET ${sets}, updated_at = datetime('now'), updated_by = ?${keys.length + 1} WHERE id = ?${keys.length + 2} AND deleted = 0`)
    .bind(...keys.map((k) => f[k]), data.user, params.id).run();
  if (!r.meta.changes) return Response.json({ error: "Aufgabe nicht gefunden" }, { status: 404 });
  return Response.json({ ok: true });
};

export const onDelete = async ({ env, params, data }: Ctx) => {
  await env.DB.prepare("UPDATE todos SET deleted = 1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?1").bind(params.id, data.user).run();
  return Response.json({ ok: true });
};
