import type { Env } from "../../lib/auth";

/* Angebotsnummern-Zähler: wird nie kleiner, damit zwei Geräte keine Nummer doppelt vergeben. */
export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as { lastId?: unknown } | null;
  const id = Math.floor(Number(body?.lastId));
  if (!Number.isFinite(id) || id < 0) return Response.json({ error: "Ungültig" }, { status: 400 });
  const row = await env.DB.prepare(
    "INSERT INTO meta (k, v) VALUES ('lastId', ?1) " +
    "ON CONFLICT(k) DO UPDATE SET v = CAST(MAX(CAST(v AS INTEGER), CAST(excluded.v AS INTEGER)) AS TEXT) RETURNING v"
  ).bind(String(id)).first<{ v: string }>();
  return Response.json({ lastId: Number(row?.v ?? id) });
};
