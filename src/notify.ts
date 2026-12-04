import type { Env } from "../lib/auth";

/* Benachrichtigungen (Glocke oben in der Leiste). */
type Ctx = { request: Request; env: Env; data: { user: string; uid: string } };
const newId = () => "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export type Note = { uid: string; kind: string; text: string; link?: string | null; actor?: string | null };

/* Legt Benachrichtigungen an – nie an den Auslöser selbst, nie an Ben, keine doppelten Empfänger. */
export function notifyStatements(env: Env, notes: Note[]) {
  const seen = new Set<string>();
  return notes
    .filter((n) => n.uid && n.uid !== n.actor && n.uid !== "ben" && n.uid !== "lokal" && !seen.has(n.uid + "|" + n.kind + "|" + n.link) && seen.add(n.uid + "|" + n.kind + "|" + n.link))
    .map((n) => env.DB.prepare("INSERT INTO notifications (id, uid, kind, text, link, actor) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
      .bind(newId(), n.uid, n.kind, n.text.slice(0, 300), n.link ?? null, n.actor ?? null));
}
export async function notify(env: Env, notes: Note[]) {
  const st = notifyStatements(env, notes);
  if (st.length) await env.DB.batch(st);
}

export const onList = async ({ env, data }: Ctx) => {
  const [list, cnt] = await Promise.all([
    env.DB.prepare(`SELECT n.id, n.kind, n.text, n.link, n.created_at, n.read_at, IFNULL(u.name, n.actor) AS actor_name
      FROM notifications n LEFT JOIN users u ON u.uid = n.actor WHERE n.uid = ?1 ORDER BY n.created_at DESC, n.id DESC LIMIT 40`).bind(data.uid).all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM notifications WHERE uid = ?1 AND read_at IS NULL").bind(data.uid).first<{ n: number }>(),
  ]);
  return Response.json({ ungelesen: cnt?.n ?? 0, eintraege: list.results });
};

/* POST {ids:[...]} oder {alle:true} */
export const onRead = async ({ request, env, data }: Ctx) => {
  const b = (await request.json().catch(() => ({}))) as { ids?: unknown; alle?: unknown };
  if (b.alle) {
    await env.DB.prepare("UPDATE notifications SET read_at = datetime('now') WHERE uid = ?1 AND read_at IS NULL").bind(data.uid).run();
  } else if (Array.isArray(b.ids) && b.ids.length) {
    const ids = b.ids.slice(0, 100).map(String);
    await env.DB.batch(ids.map((id) => env.DB.prepare("UPDATE notifications SET read_at = datetime('now') WHERE uid = ?1 AND id = ?2 AND read_at IS NULL").bind(data.uid, id)));
  }
  // Aufräumen: Gelesenes nach 60 Tagen löschen
  await env.DB.prepare("DELETE FROM notifications WHERE read_at IS NOT NULL AND read_at < datetime('now', '-60 days')").run();
  return Response.json({ ok: true });
};
