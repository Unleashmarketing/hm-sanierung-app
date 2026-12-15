import { ensureUser, normUid, seesFinance, type Env } from "../lib/auth";
import { notify, type Note } from "./notify";

/* Aufgaben (To-dos). Jede Person hat ihre eigene Liste (assignee); Aufgaben können anderen zugewiesen werden
   (created_by = von wem, assignee = für wen). Ben legt Aufgaben standardmäßig für Jonas an. */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };

export const STATUS = ["Offen", "In Arbeit", "Wartet", "Erledigt"];
export const PRIO = ["Hoch", "Mittel", "Niedrig"];
export const SOURCES = ["E-Mail", "Kalender", "Anruf", "Manuell", "Assistent"];
const BEN_DEFAULT = "jonas";

const newId = (p = "t") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const str = (v: unknown, max = 500) => (v == null ? null : String(v).trim().slice(0, max) || null);
const bad = (error: string, status = 400) => Response.json({ error }, { status });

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

export type Todo = {
  id: string; title: string; due: string | null; status: string; priority: string; contact: string | null; source: string; note: string | null;
  job_id: string | null; created_at: string; updated_at: string; updated_by: string | null;
  assignee: string | null; assignee_name: string | null; job_title: string | null; created_by: string | null; created_by_name: string | null; comments: number;
  beteiligt?: number; // 1 = in der Liste, weil die Person erwähnt wurde (nicht zugewiesen)
};

/* scope: "alle" | uid (Liste dieser Person) | "vergeben:<uid>" (von dieser Person an andere vergeben) */
export async function listTodos(env: Env, opts: { all?: boolean; jobId?: string; scope?: string } = {}): Promise<Todo[]> {
  let sql = `SELECT t.id, t.title, t.due, t.status, t.priority, t.contact, t.source, t.note, t.job_id, t.created_at, t.updated_at, t.updated_by,
      t.assignee, ua.name AS assignee_name, t.created_by, uc.name AS created_by_name, json_extract(j.data, '$.title') AS job_title,
      (SELECT COUNT(*) FROM todo_comments c WHERE c.todo_id = t.id AND c.deleted = 0) AS comments
    FROM todos t LEFT JOIN users ua ON ua.uid = t.assignee LEFT JOIN users uc ON uc.uid = t.created_by LEFT JOIN jobs j ON j.id = t.job_id AND j.deleted = 0
    WHERE t.deleted = 0`;
  const binds: string[] = [];
  const bind = (v: string) => { binds.push(v); return "?" + binds.length; };
  if (!opts.all) sql += " AND (t.status != 'Erledigt' OR t.updated_at > datetime('now', '-14 days'))";
  if (opts.jobId) sql += ` AND t.job_id = ${bind(opts.jobId)}`;
  const sc = opts.scope || "alle";
  if (sc.startsWith("vergeben:")) {
    const u = sc.slice(9);
    sql += ` AND t.created_by = ${bind(u)} AND IFNULL(t.assignee, '') != ${bind(u)}`;
  } else if (sc !== "alle") {
    const u = bind(sc);
    sql = sql.replace("AS comments\n", `AS comments, CASE WHEN IFNULL(t.assignee, '') != ${u} THEN 1 ELSE 0 END AS beteiligt\n`);
    sql += ` AND (t.assignee = ${u} OR EXISTS (SELECT 1 FROM todo_members m WHERE m.todo_id = t.id AND m.uid = ${u}))`;
  }
  sql += " ORDER BY CASE t.status WHEN 'Erledigt' THEN 1 ELSE 0 END, CASE WHEN t.due IS NULL THEN 1 ELSE 0 END, t.due, CASE t.priority WHEN 'Hoch' THEN 0 WHEN 'Mittel' THEN 1 ELSE 2 END, t.created_at";
  const { results } = await env.DB.prepare(sql).bind(...binds).all<Todo>();
  return results;
}

/* ?fuer=ich|alle|<name> · ?von=ich (von mir an andere vergeben) · ?auftrag=<id> (alle Personen) · ?alle=1 (auch alte erledigte) */
export const onList = async ({ request, env, data }: Ctx) => {
  const u = new URL(request.url);
  const jobId = u.searchParams.get("auftrag") || undefined;
  const fuer = (u.searchParams.get("fuer") || "").trim();
  const von = (u.searchParams.get("von") || "").trim();
  let scope: string;
  if (jobId) scope = "alle";
  else if (von) scope = "vergeben:" + (von === "ich" ? data.uid : normUid(von));
  else if (!fuer) scope = data.uid === "ben" ? "alle" : data.uid;
  else scope = fuer === "alle" ? "alle" : fuer === "ich" ? data.uid : normUid(fuer);
  return Response.json({ todos: await listTodos(env, { all: u.searchParams.get("alle") === "1", jobId, scope }) });
};

/* Personen, denen Aufgaben zugewiesen werden können (jeder, der sich schon mal angemeldet hat). */
export const onUsers = async ({ env }: Ctx) => {
  const { results } = await env.DB.prepare("SELECT uid, name FROM users WHERE system = 0 ORDER BY name COLLATE NOCASE").all<{ uid: string; name: string }>();
  return Response.json({ personen: results });
};

async function resolveAssignee(env: Env, v: unknown): Promise<string> {
  const uid = normUid(String(v ?? ""));
  if (!uid) throw new Error("Für wen? Name fehlt");
  const row = await env.DB.prepare("SELECT uid FROM users WHERE uid = ?1 AND system = 0").bind(uid).first<{ uid: string }>();
  if (!row) throw new Error(`Unbekannte Person „${String(v).trim()}“. Die Person muss sich einmal im Hub angemeldet haben.`);
  return row.uid;
}

async function fields(env: Env, b: Record<string, unknown>, partial: boolean) {
  const out: Record<string, string | null> = {};
  if (!partial || "title" in b) { const t = str(b.title, 300); if (!t) throw new Error("title fehlt"); out.title = t; }
  if ("due" in b) out.due = normDate(b.due);
  if ("status" in b) { if (!STATUS.includes(String(b.status))) throw new Error("status: " + STATUS.join(", ")); out.status = String(b.status); }
  if ("priority" in b) { if (!PRIO.includes(String(b.priority))) throw new Error("priority: " + PRIO.join(", ")); out.priority = String(b.priority); }
  if ("contact" in b) out.contact = str(b.contact, 200);
  if ("source" in b) out.source = SOURCES.includes(String(b.source)) ? String(b.source) : "Manuell";
  if ("note" in b) out.note = str(b.note, 4000);
  if ("job_id" in b) out.job_id = str(b.job_id, 80);
  if ("assignee" in b && String(b.assignee ?? "").trim()) out.assignee = await resolveAssignee(env, b.assignee);
  return out;
}

export const onCreate = async ({ request, env, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return bad("Ungültig");
  let f;
  try { f = await fields(env, b, false); } catch (e) { return bad((e as Error).message); }
  const isBen = data.uid === "ben";
  if (!isBen && data.uid !== "lokal") await ensureUser(env, data.user);
  const assignee = f.assignee ?? (isBen ? BEN_DEFAULT : data.uid);
  const id = newId();
  await env.DB.prepare("INSERT INTO todos (id, title, due, status, priority, contact, source, note, job_id, updated_by, assignee, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)")
    .bind(id, f.title, f.due ?? null, f.status ?? "Offen", f.priority ?? "Mittel", f.contact ?? null, f.source ?? (isBen ? "E-Mail" : "Manuell"), f.note ?? null, f.job_id ?? null, data.user, assignee, data.uid).run();
  if (assignee !== data.uid) {
    await notify(env, [{ uid: assignee, kind: "aufgabe", actor: data.uid, text: `${data.user} hat dir eine Aufgabe gegeben: ${f.title}`, link: `/aufgaben.html?aufgabe=${id}` }]);
  }
  return Response.json({ ok: true, id, assignee });
};

export const onUpdate = async ({ request, env, params, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return bad("Ungültig");
  let f;
  try { f = await fields(env, b, true); } catch (e) { return bad((e as Error).message); }
  const keys = Object.keys(f);
  if (!keys.length) return bad("Nichts zu ändern");
  const before = await env.DB.prepare("SELECT title, status, assignee, created_by FROM todos WHERE id = ?1 AND deleted = 0").bind(params.id)
    .first<{ title: string; status: string; assignee: string | null; created_by: string | null }>();
  if (!before) return bad("Aufgabe nicht gefunden", 404);
  const sets = keys.map((k, i) => `${k} = ?${i + 1}`).join(", ");
  const r = await env.DB.prepare(`UPDATE todos SET ${sets}, updated_at = datetime('now'), updated_by = ?${keys.length + 1} WHERE id = ?${keys.length + 2} AND deleted = 0`)
    .bind(...keys.map((k) => f[k]), data.user, params.id).run();
  if (!r.meta.changes) return bad("Aufgabe nicht gefunden", 404);
  const title = f.title ?? before.title, link = `/aufgaben.html?aufgabe=${params.id}`, notes: Note[] = [];
  if (f.assignee && f.assignee !== before.assignee) notes.push({ uid: f.assignee, kind: "aufgabe", actor: data.uid, text: `${data.user} hat dir eine Aufgabe gegeben: ${title}`, link });
  if (f.status === "Erledigt" && before.status !== "Erledigt") {
    for (const u of [before.created_by, before.assignee]) if (u) notes.push({ uid: u, kind: "erledigt", actor: data.uid, text: `${data.user} hat erledigt: ${title}`, link });
  }
  await notify(env, notes);
  return Response.json({ ok: true });
};

/* Eine Aufgabe (für Links aus Benachrichtigungen) */
export const onGet = async ({ env, params }: Ctx) => {
  const t = await env.DB.prepare(`SELECT t.id, t.title, t.due, t.status, t.priority, t.contact, t.source, t.note, t.job_id, t.created_at, t.updated_at, t.updated_by,
      t.assignee, ua.name AS assignee_name, t.created_by, uc.name AS created_by_name, json_extract(j.data, '$.title') AS job_title,
      (SELECT COUNT(*) FROM todo_comments c WHERE c.todo_id = t.id AND c.deleted = 0) AS comments
    FROM todos t LEFT JOIN users ua ON ua.uid = t.assignee LEFT JOIN users uc ON uc.uid = t.created_by LEFT JOIN jobs j ON j.id = t.job_id AND j.deleted = 0 WHERE t.id = ?1 AND t.deleted = 0`).bind(params.id).first();
  return t ? Response.json({ todo: t }) : bad("Aufgabe nicht gefunden", 404);
};

export const onDelete = async ({ env, params, data }: Ctx) => {
  await env.DB.prepare("UPDATE todos SET deleted = 1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?1").bind(params.id, data.user).run();
  return Response.json({ ok: true });
};

/* Kommentare zu einer Aufgabe – kleiner Verlauf zum Absprechen */
export const onComments = async ({ env, params }: Ctx) => {
  const [c, m] = await Promise.all([
    env.DB.prepare(
      `SELECT c.id, c.text, c.created_at, c.author, IFNULL(u.name, c.author) AS author_name
       FROM todo_comments c LEFT JOIN users u ON u.uid = c.author WHERE c.todo_id = ?1 AND c.deleted = 0 ORDER BY c.created_at, c.id`
    ).bind(params.id).all(),
    env.DB.prepare("SELECT m.uid, IFNULL(u.name, m.uid) AS name FROM todo_members m LEFT JOIN users u ON u.uid = m.uid WHERE m.todo_id = ?1 ORDER BY m.created_at").bind(params.id).all(),
  ]);
  return Response.json({ kommentare: c.results, beteiligte: m.results });
};

/* Beteiligte Person wieder entfernen (sieht die Aufgabe dann nicht mehr in der eigenen Liste) */
export const onMemberDelete = async ({ env, params }: Ctx) => {
  let uid = params.uid; try { uid = decodeURIComponent(uid); } catch { /* roh */ }
  await env.DB.prepare("DELETE FROM todo_members WHERE todo_id = ?1 AND uid = ?2").bind(params.id, uid).run();
  return Response.json({ ok: true });
};

export const onComment = async ({ request, env, params, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as { text?: unknown; mentions?: unknown } | null;
  const text = str(b?.text, 2000);
  if (!text) return bad("Kommentar ist leer");
  const t = await env.DB.prepare("SELECT id, title, assignee, created_by FROM todos WHERE id = ?1 AND deleted = 0").bind(params.id)
    .first<{ id: string; title: string; assignee: string | null; created_by: string | null }>();
  if (!t) return bad("Aufgabe nicht gefunden", 404);
  if (data.uid !== "ben" && data.uid !== "lokal") await ensureUser(env, data.user);
  const id = newId("c");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO todo_comments (id, todo_id, author, text) VALUES (?1, ?2, ?3, ?4)").bind(id, params.id, data.uid, text),
    env.DB.prepare("UPDATE todos SET updated_at = datetime('now'), updated_by = ?2 WHERE id = ?1").bind(params.id, data.user),
  ]);
  /* @-Erwähnungen: nur gültige Konten, deren @Name auch wirklich im Text steht. Erwähnte werden Beteiligte
     (sehen die Aufgabe in ihrer Liste) und bekommen eine eigene Benachrichtigung. */
  const wanted = Array.isArray(b?.mentions) ? [...new Set(b!.mentions.map((x) => normUid(String(x))))].slice(0, 20) : [];
  let mentioned: { uid: string; name: string }[] = [];
  if (wanted.length) {
    const ph = wanted.map((_, i) => "?" + (i + 1)).join(",");
    const { results } = await env.DB.prepare(`SELECT uid, name FROM users WHERE system = 0 AND uid IN (${ph})`).bind(...wanted).all<{ uid: string; name: string }>();
    const low = text.toLocaleLowerCase("de-DE");
    mentioned = results.filter((u) => low.includes("@" + u.name.toLocaleLowerCase("de-DE")));
    const add = mentioned.filter((u) => u.uid !== t.assignee);
    if (add.length) await env.DB.batch(add.map((u) => env.DB.prepare("INSERT OR IGNORE INTO todo_members (todo_id, uid, added_by) VALUES (?1, ?2, ?3)").bind(params.id, u.uid, data.uid)));
  }
  const { results: others } = await env.DB.prepare(
    "SELECT author AS uid FROM todo_comments WHERE todo_id = ?1 AND deleted = 0 UNION SELECT uid FROM todo_members WHERE todo_id = ?1"
  ).bind(params.id).all<{ uid: string }>();
  const short = text.length > 80 ? text.slice(0, 79) + "…" : text;
  const link = `/aufgaben.html?aufgabe=${params.id}&kommentare=1`;
  const isMentioned = new Set(mentioned.map((u) => u.uid));
  await notify(env, [
    ...mentioned.map((u) => ({ uid: u.uid, kind: "erwaehnung", actor: data.uid, text: `${data.user} hat dich erwähnt – „${t.title}“: ${short}`, link })),
    ...[t.assignee, t.created_by, ...others.map((o) => o.uid)].filter((u): u is string => !!u && !isMentioned.has(u))
      .map((u) => ({ uid: u, kind: "kommentar", actor: data.uid, text: `${data.user} zu „${t.title}“: ${short}`, link })),
  ]);
  return Response.json({ ok: true, id, erwaehnt: mentioned.map((u) => u.name) });
};

export const onCommentDelete = async ({ env, params, data }: Ctx) => {
  const r = await env.DB.prepare("UPDATE todo_comments SET deleted = 1 WHERE id = ?1 AND author = ?2").bind(params.id, data.uid).run();
  if (!r.meta.changes) return bad("Nur eigene Kommentare können gelöscht werden", 403);
  return Response.json({ ok: true });
};

/* Wer bin ich? Legt dabei das Konto an, falls jemand noch mit einem alten Cookie angemeldet ist. */
export const onMe = async ({ env, data }: Ctx) => {
  if (data.uid === "ben" || data.uid === "lokal") return Response.json({ user: data.user, uid: data.uid, finanzen: seesFinance(data.uid) });
  const u = await ensureUser(env, data.user);
  return Response.json({ user: u.name, uid: u.uid, finanzen: seesFinance(u.uid) });
};
