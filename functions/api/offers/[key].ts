import type { Env } from "../../../lib/auth";

/* Ein Angebot speichern (PUT) oder ins Archiv legen (DELETE).
   Gelöscht wird nie endgültig: das Angebot bekommt deleted = 1 und bleibt in der Datenbank. */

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
