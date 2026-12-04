import type { Env } from "../lib/auth";
import { purgeDeleted } from "./offers";

/* Lädt alles, was die Seiten beim Start brauchen: Einstellungen, Angebote, Zähler, Nutzer. */
export const onRequestGet: PagesFunction<Env, string, { user: string }> = async ({ env, data }) => {
  await purgeDeleted(env);
  const [s, offers, meta] = await env.DB.batch([
    env.DB.prepare("SELECT data FROM settings WHERE id = 1"),
    env.DB.prepare("SELECT data FROM offers WHERE deleted = 0 ORDER BY sort ASC"),
    env.DB.prepare("SELECT v FROM meta WHERE k = 'lastId'"),
  ]);
  const settingsRow = s.results[0] as { data: string } | undefined;
  return Response.json({
    user: data.user,
    settings: settingsRow ? JSON.parse(settingsRow.data) : {},
    drafts: (offers.results as { data: string }[]).map((r) => JSON.parse(r.data)),
    lastId: Number((meta.results[0] as { v: string } | undefined)?.v ?? 100),
  });
};
