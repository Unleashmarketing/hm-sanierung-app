import { currentUser, type Env } from "../../lib/auth";

/* Jede Anfrage an /api/* braucht eine gültige Anmeldung über Cloudflare Access. */
export const onRequest: PagesFunction<Env, string, { user: string }> = async (ctx) => {
  const user = await currentUser(ctx.request, ctx.env);
  if (!user) {
    return Response.json({ error: "Nicht angemeldet. Bitte Seite neu laden." }, { status: 401 });
  }
  ctx.data.user = user;
  const res = await ctx.next();
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "no-store");
  return out;
};
