/* HM Hub · Cloudflare Worker
   Liefert die Seiten aus public/ (statische Dateien) und beantwortet /api/*.
   Alles außer Login-Seite, Icons und App-Dateien braucht eine Anmeldung. */
import { clearCookie, login, makeCookie, needsRenewal, readSession, readToken, readWidgetToken, seesFinance, type Env } from "../lib/auth";
import * as state from "./state";
import * as settings from "./settings";
import * as meta from "./meta";
import * as offers from "./offers";
import * as pdf from "./angebot-pdf";
import * as ki from "./ki-angebot";
import * as importer from "./import";
import * as assistant from "./assistant";
import * as kataloge from "./kataloge";
import * as todos from "./todos";
import * as notes from "./notify";
import * as kunden from "./kunden";
import * as rechnungen from "./rechnungen";
import * as jobs from "./jobs";
import * as offersApi from "./offers-api";
import * as runs from "./runs";
import * as kalender from "./kalender";
import * as stand from "./stand";
import * as finanzen from "./finanzen";
import * as spalten from "./spalten";
import * as widget from "./widget";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (ctx: any) => Promise<Response> | Response;
type Route = { path: RegExp; methods: Record<string, Handler | undefined> };

const ROUTES: Route[] = [
  { path: /^\/api\/state$/, methods: { GET: state.onRequestGet } },
  { path: /^\/api\/settings$/, methods: { PUT: settings.onRequestPut } },
  { path: /^\/api\/meta$/, methods: { PUT: meta.onRequestPut } },
  { path: /^\/api\/offers-geloescht$/, methods: { GET: offers.onDeletedList } },
  { path: /^\/api\/offers\/(?<key>[^/]+)\/wiederherstellen$/, methods: { POST: offers.onRestore } },
  { path: /^\/api\/offers\/(?<key>[^/]+)$/, methods: { PUT: offers.onRequestPut, DELETE: offers.onRequestDelete } },
  { path: /^\/api\/angebot-pdf$/, methods: { POST: pdf.onRequestPost } },
  { path: /^\/api\/ki-angebot$/, methods: { POST: ki.onRequestPost } },
  { path: /^\/api\/import$/, methods: { POST: importer.onRequestPost } },
  { path: /^\/api\/assistant$/, methods: { POST: assistant.onRequestPost } },
  { path: /^\/api\/me$/, methods: { GET: todos.onMe } },
  { path: /^\/api\/benachrichtigungen$/, methods: { GET: notes.onList } },
  { path: /^\/api\/benachrichtigungen\/gelesen$/, methods: { POST: notes.onRead } },
  { path: /^\/api\/auftraege\/(?<id>[^/]+)\/rechnungen$/, methods: { POST: rechnungen.onUpload } },
  { path: /^\/api\/kunden$/, methods: { GET: kunden.onList, POST: kunden.onCreate } },
  { path: /^\/api\/kunden\/(?<id>[^/]+)$/, methods: { GET: kunden.onGet, PATCH: kunden.onUpdate, DELETE: kunden.onDelete } },
  { path: /^\/api\/personen$/, methods: { GET: todos.onUsers } },
  { path: /^\/api\/todos\/(?<id>[^/]+)\/kommentare$/, methods: { GET: todos.onComments, POST: todos.onComment } },
  { path: /^\/api\/todos\/(?<id>[^/]+)\/beteiligte\/(?<uid>[^/]+)$/, methods: { DELETE: todos.onMemberDelete } },
  { path: /^\/api\/kommentare\/(?<id>[^/]+)$/, methods: { DELETE: todos.onCommentDelete } },
  { path: /^\/api\/kataloge$/, methods: { GET: kataloge.onRequestList } },
  { path: /^\/api\/kataloge\/(?<id>[^/]+)$/, methods: { PUT: kataloge.onRequestPut, DELETE: kataloge.onRequestDelete } },
  { path: /^\/api\/todos$/, methods: { GET: todos.onList, POST: todos.onCreate } },
  { path: /^\/api\/todos\/(?<id>[^/]+)$/, methods: { GET: todos.onGet, PATCH: todos.onUpdate, DELETE: todos.onDelete } },
  { path: /^\/api\/auftraege$/, methods: { GET: jobs.onList, POST: jobs.onCreate } },
  { path: /^\/api\/auftraege\/(?<id>[^/]+)$/, methods: { GET: jobs.onGet, PATCH: jobs.onUpdate, DELETE: jobs.onDelete } },
  { path: /^\/api\/auftraege\/(?<id>[^/]+)\/dokumente$/, methods: { POST: jobs.onUpload } },
  { path: /^\/api\/dokumente\/(?<id>[^/]+)$/, methods: { GET: jobs.onDownload, DELETE: jobs.onDocDelete } },
  { path: /^\/api\/preise$/, methods: { GET: offersApi.onPrices } },
  { path: /^\/api\/angebote$/, methods: { GET: offersApi.onList, POST: offersApi.onCreate } },
  { path: /^\/api\/angebote\/(?<nr>[^/]+)$/, methods: { GET: offersApi.onGet, PATCH: offersApi.onUpdate } },
  { path: /^\/api\/angebote\/(?<nr>[^/]+)\/pdf$/, methods: { GET: offersApi.onPdf } },
  { path: /^\/api\/finanzen$/, methods: { GET: finanzen.onList } },
  { path: /^\/api\/finanzen\/auslesen$/, methods: { POST: finanzen.onRead } },
  { path: /^\/api\/finanzen\/buchen$/, methods: { POST: finanzen.onBook } },
  { path: /^\/api\/finanzen\/(?<dir>ein|aus)\/(?<id>[^/]+)$/, methods: { PATCH: finanzen.onUpdate, DELETE: finanzen.onDelete } },
  { path: /^\/api\/spalten$/, methods: { GET: spalten.onList, POST: spalten.onCreate } },
  { path: /^\/api\/spalten\/(?<key>[\w-]+)$/, methods: { PATCH: spalten.onUpdate, DELETE: spalten.onDelete } },
  { path: /^\/api\/widget$/, methods: { GET: widget.onGet } },
  { path: /^\/api\/widget\/abhaken$/, methods: { POST: widget.onHaken } },
  { path: /^\/api\/widget\/schluessel$/, methods: { GET: widget.onKey, POST: widget.onNewKey } },
  { path: /^\/api\/stand$/, methods: { GET: stand.onGet } },
  { path: /^\/api\/kalender$/, methods: { GET: kalender.onGet } },
  { path: /^\/api\/kalender\/termine$/, methods: { PUT: kalender.onSync } },
  { path: /^\/api\/ben\/merker$/, methods: { GET: runs.onMerkerGet, PUT: runs.onMerkerPut } },
  { path: /^\/api\/sekretariat$/, methods: { GET: runs.onList, POST: runs.onCreate } },
];

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

/* Ohne Anmeldung erreichbar: Login-Seite und was Browser/App zum Installieren brauchen. */
const PUBLIC = /^\/(login(\.html)?|manifest\.webmanifest|sw\.js|pwa\.js|favicon\.png|icons\/[\w.-]+)$/;

const wantsPage = (req: Request, path: string) =>
  req.method === "GET" && (path === "/" || path.endsWith(".html") || !path.includes(".") || (req.headers.get("Accept") || "").includes("text/html"));

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/login" && request.method === "POST") return login(request, env);
    if (path === "/api/logout" && request.method === "POST") {
      return json({ ok: true }, 200, { "Set-Cookie": clearCookie() });
    }
    if (PUBLIC.test(path)) return env.ASSETS.fetch(request);

    const session = (await readSession(request, env)) ?? (path.startsWith("/api/") && path !== "/api/import" ? await readToken(request, env) : null)
      // Der Widget-Schlüssel darf nur den Überblick lesen und eigene Aufgaben abhaken
      ?? ((path === "/api/widget" && request.method === "GET") || (path === "/api/widget/abhaken" && request.method === "POST") ? await readWidgetToken(request, env) : null);
    if (!session) {
      if (!path.startsWith("/api/") && wantsPage(request, path)) {
        const next = path + url.search;
        return Response.redirect(`${url.origin}/login?next=${encodeURIComponent(next)}`, 302);
      }
      return json({ error: "Nicht angemeldet. Bitte Seite neu laden." }, 401);
    }

    // Finanzen nur für Jonas und Sascha: Seite und Daten sind für alle anderen gesperrt.
    if (!seesFinance(session.uid)) {
      if (/^\/api\/finanzen(\/|$)/.test(path)) return json({ error: "Finanzen sind nur für Jonas und Sascha sichtbar." }, 403);
      if (/^\/finanzen(\.html|\/|$)/.test(path)) return Response.redirect(`${url.origin}/`, 302);
    }

    let res: Response;
    if (!path.startsWith("/api/")) {
      res = await env.ASSETS.fetch(request);
    } else {
      const route = ROUTES.find((r) => r.path.test(path));
      if (!route) return json({ error: "Nicht gefunden" }, 404);
      const handler = route.methods[request.method];
      if (!handler) return json({ error: "Methode nicht erlaubt" }, 405);
      const params = (path.match(route.path)?.groups ?? {}) as Record<string, string>;
      try {
        const out = await handler({ request, env, params, data: { user: session.name, uid: session.uid }, waitUntil: ctx.waitUntil.bind(ctx) });
        res = new Response(out.body, out);
        res.headers.set("cache-control", "no-store");
      } catch (err) {
        console.error("api error", path, err);
        return json({ error: "Serverfehler" }, 500);
      }
    }

    // Angemeldet bleiben: Cookie regelmäßig erneuern.
    if (env.DEV_NO_AUTH !== "1" && session.uid !== "ben" && !request.headers.has("Authorization") && needsRenewal(session)) {
      res = new Response(res.body, res);
      res.headers.append("Set-Cookie", await makeCookie(env, session.name));
    }
    return res;
  },
} satisfies ExportedHandler<Env>;
