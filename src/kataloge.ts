import type { Env } from "../lib/auth";

/* Gespeicherte Produktkataloge: Liste, speichern, löschen (gelöschte bleiben als Archiv). */
export const onRequestList: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare("SELECT id, data FROM kataloge WHERE deleted = 0").all<{ id: string; data: string }>();
  return Response.json({ kataloge: results.map((r) => ({ ...JSON.parse(r.data), id: r.id })) });
};

const validId = (id: string) => /^[A-Za-z0-9_-]{1,80}$/.test(id);

export const onRequestPut: PagesFunction<Env, "id", { user: string }> = async ({ request, env, params, data }) => {
  const id = String(params.id);
  if (!validId(id)) return Response.json({ error: "Ungültige ID" }, { status: 400 });
  const text = await request.text();
  if (text.length > 500_000) return Response.json({ error: "Zu groß" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "Ungültig" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Ungültig" }, { status: 400 });
  await env.DB.prepare(
    "INSERT INTO kataloge (id, data, deleted, updated_by) VALUES (?1, ?2, 0, ?3) " +
    "ON CONFLICT(id) DO UPDATE SET data = excluded.data, deleted = 0, updated_at = datetime('now'), updated_by = excluded.updated_by"
  ).bind(id, JSON.stringify(body), data.user).run();
  return Response.json({ ok: true });
};

export const onRequestDelete: PagesFunction<Env, "id", { user: string }> = async ({ env, params, data }) => {
  const id = String(params.id);
  if (!validId(id)) return Response.json({ error: "Ungültige ID" }, { status: 400 });
  await env.DB.prepare("UPDATE kataloge SET deleted = 1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?1").bind(id, data.user).run();
  return Response.json({ ok: true });
};
