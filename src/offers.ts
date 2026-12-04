import type { Env } from "../lib/auth";

/* Ein Angebot speichern (PUT) oder löschen (DELETE).
   Gelöscht heißt erst: deleted = 1 (Reiter „Gelöscht“). Nach 14 Tagen wird es endgültig entfernt (purgeDeleted). */

const keyOf = (p: string | string[]) => decodeURIComponent(Array.isArray(p) ? p.join("/") : p);

export const onRequestPut: PagesFunction<Env, "key", { user: string }> = async ({ request, env, params, data }) => {
  const key = keyOf(params.key);
  if (!key || key.length > 200) return Response.json({ error: "Ungültiger Schlüssel" }, { status: 400 });
  const text = await request.text();
  if (text.length > 1_500_000) return Response.json({ error: "Angebot zu groß" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "Ungültig" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Ungültig" }, { status: 400 });
  await env.DB.prepare(
    "INSERT INTO offers (key, data, sort, deleted, updated_by) VALUES (?1, ?2, ?3, 0, ?4) " +
    "ON CONFLICT(key) DO UPDATE SET data = excluded.data, deleted = 0, updated_at = datetime('now'), updated_by = excluded.updated_by"
  ).bind(key, JSON.stringify(body), -Date.now(), data.user).run();
  return Response.json({ ok: true });
};

export const onRequestDelete: PagesFunction<Env, "key", { user: string }> = async ({ env, params, data }) => {
  const key = keyOf(params.key);
  await env.DB.prepare("UPDATE offers SET deleted = 1, updated_at = datetime('now'), updated_by = ?2 WHERE key = ?1")
    .bind(key, data.user).run();
  return Response.json({ ok: true });
};

/* Papierkorb: gelöschte Angebote bleiben 14 Tage abrufbar und wiederherstellbar, danach werden sie endgültig entfernt. */
export const KEEP_DAYS = 14;
export async function purgeDeleted(env: Env) {
  await env.DB.prepare(`DELETE FROM offers WHERE deleted = 1 AND updated_at < datetime('now', '-${KEEP_DAYS} days')`).run();
}

export const onDeletedList: PagesFunction<Env, string, { user: string }> = async ({ env }) => {
  await purgeDeleted(env);
  const { results } = await env.DB.prepare("SELECT key, data, updated_at, updated_by FROM offers WHERE deleted = 1 ORDER BY updated_at DESC")
    .all<{ key: string; data: string; updated_at: string; updated_by: string | null }>();
  return Response.json({
    tage: KEEP_DAYS,
    geloescht: results.map((r) => ({ key: r.key, offer: JSON.parse(r.data), deleted_at: r.updated_at + "Z", deleted_by: r.updated_by })),
  });
};

export const onRestore: PagesFunction<Env, "key", { user: string }> = async ({ env, params, data }) => {
  const key = keyOf(params.key);
  const r = await env.DB.prepare("UPDATE offers SET deleted = 0, sort = ?3, updated_at = datetime('now'), updated_by = ?2 WHERE key = ?1 AND deleted = 1")
    .bind(key, data.user, -Date.now()).run();
  if (!r.meta.changes) return Response.json({ error: "Nicht im Papierkorb gefunden" }, { status: 404 });
  return Response.json({ ok: true });
};
