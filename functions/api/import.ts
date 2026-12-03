import type { Env } from "../../lib/auth";

/* Einmaliger Umzug aus dem alten Angebotstool (Lovable/Supabase).
   Übernimmt Einstellungen, alle Angebote in ihrer Reihenfolge und den Nummernzähler.
   Läuft nur, solange der Hub noch keine Angebote hat (sonst mit ?force=1). */
type Body = { settings?: unknown; drafts?: unknown; lastId?: unknown };

const keyOf = (d: Record<string, unknown>) =>
  d && (d.offerId || d.savedAt) ? String(d.offerId || "") + "|" + String(d.type || "entr") : null;

export const onRequestPost: PagesFunction<Env, string, { user: string }> = async ({ request, env, data }) => {
  const force = new URL(request.url).searchParams.get("force") === "1";
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM offers").first<{ n: number }>();
  if ((count?.n ?? 0) > 0 && !force) {
    return Response.json({ error: `Im Hub liegen schon ${count?.n} Angebote. Umzug wurde nicht wiederholt.` }, { status: 409 });
  }
  const text = await request.text();
  if (text.length > 40_000_000) return Response.json({ error: "Zu groß" }, { status: 413 });
  let body: Body;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "Ungültig" }, { status: 400 }); }
  const drafts = Array.isArray(body.drafts) ? (body.drafts as Record<string, unknown>[]) : [];

  const stmts: D1PreparedStatement[] = [];
  if (body.settings && typeof body.settings === "object" && !Array.isArray(body.settings)) {
    stmts.push(env.DB.prepare(
      "INSERT INTO settings (id, data, updated_by) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = datetime('now'), updated_by = excluded.updated_by"
    ).bind(JSON.stringify(body.settings), data.user + " (Umzug)"));
  }
  const seen = new Set<string>();
  let skipped = 0;
  drafts.forEach((d, i) => {
    const key = keyOf(d);
    if (!key || seen.has(key)) { skipped++; return; }
    seen.add(key);
    stmts.push(env.DB.prepare(
      "INSERT INTO offers (key, data, sort, deleted, updated_by) VALUES (?1, ?2, ?3, 0, ?4) " +
      "ON CONFLICT(key) DO UPDATE SET data = excluded.data, sort = excluded.sort, deleted = 0, updated_at = datetime('now'), updated_by = excluded.updated_by"
    ).bind(key, JSON.stringify(d), i, data.user + " (Umzug)"));
  });
  const lastId = Math.floor(Number(body.lastId));
  if (Number.isFinite(lastId) && lastId > 0) {
    stmts.push(env.DB.prepare(
      "INSERT INTO meta (k, v) VALUES ('lastId', ?1) ON CONFLICT(k) DO UPDATE SET v = CAST(MAX(CAST(v AS INTEGER), CAST(excluded.v AS INTEGER)) AS TEXT)"
    ).bind(String(lastId)));
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  return Response.json({ ok: true, offers: seen.size, skipped });
};
