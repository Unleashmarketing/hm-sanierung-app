/* HM Hub · Cloudflare Worker
   Liefert die Seiten aus public/ (statische Dateien) und beantwortet /api/*.
   Jede API-Anfrage braucht eine gültige Anmeldung über Cloudflare Access. */
import { currentUser, type Env } from "../lib/auth";
import * as state from "./state";
import * as settings from "./settings";
import * as meta from "./meta";
import * as offers from "./offers";
import * as pdf from "./angebot-pdf";
import * as ki from "./ki-angebot";
import * as importer from "./import";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (ctx: any) => Promise<Response> | Response;
type Route = { path: RegExp; methods: Record<string, Handler | undefined> };

const ROUTES: Route[] = [
  { path: /^\/api\/state$/, methods: { GET: state.onRequestGet } },
  { path: /^\/api\/settings$/, methods: { PUT: settings.onRequestPut } },
  { path: /^\/api\/meta$/, methods: { PUT: meta.onRequestPut } },
  { path: /^\/api\/offers\/(?<key>[^/]+)$/, methods: { PUT: offers.onRequestPut, DELETE: offers.onRequestDelete } },
  { path: /^\/api\/angebot-pdf$/, methods: { POST: pdf.onRequestPost } },
  { path: /^\/api\/ki-angebot$/, methods: { POST: ki.onRequestPost } },
  { path: /^\/api\/import$/, methods: { POST: importer.onRequestPost } },
];

const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    const route = ROUTES.find((r) => r.path.test(url.pathname));
    if (!route) return json({ error: "Nicht gefunden" }, 404);
    const handler = route.methods[request.method];
    if (!handler) return json({ error: "Methode nicht erlaubt" }, 405);

    const user = await currentUser(request, env);
    if (!user) return json({ error: "Nicht angemeldet. Bitte Seite neu laden." }, 401);

    const params = (url.pathname.match(route.path)?.groups ?? {}) as Record<string, string>;
    try {
      const res = await handler({ request, env, params, data: { user }, waitUntil: ctx.waitUntil.bind(ctx) });
      const out = new Response(res.body, res);
      out.headers.set("cache-control", "no-store");
      return out;
    } catch (err) {
      console.error("api error", url.pathname, err);
      return json({ error: "Serverfehler" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
