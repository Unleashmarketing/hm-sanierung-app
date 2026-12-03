import type { Env } from "../../lib/auth";

/* Speichert Firmendaten, Preise und eigene Kategorien. */
export const onRequestPut: PagesFunction<Env, string, { user: string }> = async ({ request, env, data }) => {
  const text = await request.text();
  if (text.length > 2_000_000) return Response.json({ error: "Zu groß" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "Ungültig" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "Ungültig" }, { status: 400 });
  await env.DB.prepare(
    "INSERT INTO settings (id, data, updated_at, updated_by) VALUES (1, ?1, datetime('now'), ?2) " +
    "ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, updated_by = excluded.updated_by"
  ).bind(JSON.stringify(body), data.user).run();
  return Response.json({ ok: true });
};
