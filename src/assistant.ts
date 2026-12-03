import type { Env } from "../lib/auth";

/* KI-Assistent im Dashboard: findet Angebote, beantwortet Fragen dazu und schlägt Aktionen vor
   (Angebot öffnen, neues Angebot per KI starten, als erledigt markieren, Bereich öffnen).
   Ändern tut er selbst nichts: jede Aktion erscheint als Knopf, den der Mitarbeiter drückt. */

type Msg = { role: "user" | "assistant"; content: string };
type Offer = Record<string, unknown> & {
  offerId?: string; type?: string; done?: boolean; recipient?: string; event?: string; location?: string;
  totalBrutto?: number; savedAt?: string; date?: string; clerk?: string;
  positions?: { desc?: string; amt?: number; qty?: number; unit?: string }[];
};

const firstLine = (s: unknown) =>
  String(s ?? "").split("\n").map((x) => x.trim()).filter((x) => x && !/^(firma|z\.\s*h)/i.test(x))[0] || "";

const brief = (d: Offer) => ({
  offerId: d.offerId || "",
  typ: d.type === "bad" ? "Badsanierung" : "Entrümpelung/Sanierung",
  status: d.done ? "erledigt" : "offen",
  kunde: firstLine(d.recipient),
  betreff: d.event || "",
  ort: d.location || "",
  brutto: Math.round((Number(d.totalBrutto) || 0) * 100) / 100,
  gespeichert: d.savedAt || "",
  wunschtermin: d.date || "",
});

async function loadOffers(env: Env): Promise<Offer[]> {
  const { results } = await env.DB.prepare("SELECT data FROM offers WHERE deleted = 0 ORDER BY sort ASC").all<{ data: string }>();
  return results.map((r) => JSON.parse(r.data) as Offer);
}

const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function search(all: Offer[], a: Record<string, unknown>) {
  const words = norm(a.query).split(/\s+/).filter(Boolean);
  const status = String(a.status || "all"), type = String(a.type || "all");
  const min = a.min_brutto != null ? Number(a.min_brutto) : -Infinity;
  const max = a.max_brutto != null ? Number(a.max_brutto) : Infinity;
  const hits = all.filter((d) => {
    if (status === "open" && d.done) return false;
    if (status === "done" && !d.done) return false;
    if (type === "bad" && d.type !== "bad") return false;
    if (type === "entr" && d.type === "bad") return false;
    const t = Number(d.totalBrutto) || 0;
    if (t < min || t > max) return false;
    if (!words.length) return true;
    const hay = norm([d.offerId, d.recipient, d.event, d.location, d.clerk, (d.positions || []).map((p) => p.desc).join(" ")].join(" "));
    return words.every((w) => hay.includes(w));
  });
  const limit = Math.min(Math.max(Number(a.limit) || 15, 1), 40);
  return { treffer: hits.length, angebote: hits.slice(0, limit).map(brief) };
}

function stats(all: Offer[]) {
  const open = all.filter((d) => !d.done);
  const sum = (xs: Offer[]) => Math.round(xs.reduce((s, d) => s + (Number(d.totalBrutto) || 0), 0));
  return {
    gesamt: all.length, offen: open.length, erledigt: all.length - open.length,
    volumen_offen_brutto: sum(open), volumen_erledigt_brutto: sum(all.filter((d) => d.done)),
    offen_bad: open.filter((d) => d.type === "bad").length, offen_entruempelung: open.filter((d) => d.type !== "bad").length,
  };
}

function detail(all: Offer[], id: unknown) {
  const d = all.find((x) => norm(x.offerId) === norm(id));
  if (!d) return { fehler: "Angebot nicht gefunden" };
  return {
    ...brief(d),
    empfaenger: String(d.recipient || ""),
    positionen: (d.positions || []).slice(0, 40).map((p) => ({ text: p.desc, menge: p.qty, einheit: p.unit, betrag: p.amt })),
  };
}

const TOOLS = [
  {
    name: "angebote_suchen",
    description: "Sucht Angebote. Alle Filter optional. query durchsucht Nummer, Kunde/Empfänger, Betreff, Ort, Sachbearbeiter und Positionen (alle Wörter müssen vorkommen).",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string" },
        status: { type: "string", enum: ["open", "done", "all"] },
        type: { type: "string", enum: ["entr", "bad", "all"] },
        min_brutto: { type: "number" }, max_brutto: { type: "number" },
        limit: { type: "number" },
      },
    },
  },
  { name: "angebot_details", description: "Details und Positionen eines Angebots per Angebotsnummer (z. B. AG-123-2026).", input_schema: { type: "object", properties: { offerId: { type: "string" } }, required: ["offerId"] } },
  { name: "kennzahlen", description: "Anzahl und Volumen offener und erledigter Angebote.", input_schema: { type: "object", properties: {} } },
  {
    name: "antworten",
    description: "Die abschließende Antwort an den Mitarbeiter. Immer als letztes aufrufen.",
    input_schema: {
      type: "object",
      required: ["reply", "actions", "offers"],
      properties: {
        reply: { type: "string", description: "Kurze, klare Antwort auf Deutsch (1-4 Sätze, du-Form)." },
        offers: { type: "array", items: { type: "string" }, description: "Angebotsnummern, die als Liste angezeigt werden sollen (max. 10)." },
        actions: {
          type: "array",
          description: "Vorgeschlagene Aktionen als Knöpfe (max. 4).",
          items: {
            type: "object",
            required: ["kind"],
            properties: {
              kind: { type: "string", enum: ["open_offer", "new_offer", "mark_done", "mark_open", "open_page"] },
              offerId: { type: "string" },
              offerType: { type: "string", enum: ["entr", "bad"], description: "für new_offer" },
              description: { type: "string", description: "für new_offer: alle bekannten Angaben zum Auftrag als Text" },
              page: { type: "string", enum: ["angebote", "einstellungen", "entruempelung", "bad"] },
            },
          },
        },
      },
    },
  },
];

const SYSTEM = (user: string, today: string) => `Du bist der Assistent im internen HM Hub der HeinzelMänner GmbH (Entrümpelung, Sanierung, Maler, Boden, Trockenbau, Abriss, Badsanierung).
Du sprichst mit ${user}. Heute ist ${today}.

Was du kannst:
- Angebote finden und Fragen dazu beantworten (Werkzeuge angebote_suchen, angebot_details, kennzahlen). Nutze sie, statt zu raten.
- Neue Angebote vorbereiten: Wenn jemand ein Angebot erstellen will, schlage die Aktion new_offer vor (offerType "bad" für Badsanierung, sonst "entr") und schreibe in description alle genannten Angaben (Kunde, Adresse, Umfang, Mengen, Etage, Termin). Das Angebot füllt dann der Kalkulations-Assistent im Rechner aus.
- Angebote als erledigt oder wieder offen markieren: nur als Aktion vorschlagen (mark_done / mark_open), nie behaupten, es sei schon passiert.
- Bereiche öffnen: open_page.

Regeln:
- Antworte immer über das Werkzeug "antworten". Kurz, freundlich, du-Form, auf Deutsch.
- Beträge sind brutto in Euro, schreibe sie deutsch (1.234,56 €).
- Erfinde keine Angebote, Zahlen oder Kunden. Wenn nichts gefunden wird, sag das und schlage eine sinnvolle Suche oder ein neues Angebot vor.
- Zeige gefundene Angebote über "offers" (Nummern), nicht als lange Liste im Text.`;

export const onRequestPost: PagesFunction<Env, string, { user: string }> = async ({ request, env, data }) => {
  const key = env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ error: "KI ist nicht eingerichtet (ANTHROPIC_API_KEY fehlt).", code: "no_key" }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { messages?: Msg[] };
  const history = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && String(m.content || "").trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: String(m.content).slice(0, 4000) }));
  if (!history.length || history[0].role !== "user" || history[history.length - 1].role !== "user") {
    return Response.json({ error: "Keine Frage erhalten." }, { status: 400 });
  }

  const all = await loadOffers(env);
  const today = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const messages: any[] = history;

  for (let step = 0; step < 6; step++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: env.KI_MODEL_FAST || env.KI_MODEL || "claude-haiku-5-5",
        max_tokens: 1500,
        system: SYSTEM(data.user, today),
        messages,
        tools: TOOLS,
        tool_choice: { type: "any" },
      }),
    }).catch(() => null);
    if (!res) return Response.json({ error: "KI nicht erreichbar. Bitte erneut versuchen." }, { status: 502 });
    if (!res.ok) {
      const detailText = await res.text().catch(() => "");
      console.error("assistant api error", res.status, detailText.slice(0, 400));
      const msg = res.status === 429 || res.status === 529 ? "Die KI ist gerade ausgelastet – bitte kurz warten." : res.status === 401 ? "Der KI-Schlüssel ist ungültig." : `KI-Fehler (${res.status}).`;
      return Response.json({ error: msg }, { status: 502 });
    }
    const out = (await res.json()) as { content: { type: string; id?: string; name?: string; input?: Record<string, unknown> }[] };
    const calls = out.content.filter((c) => c.type === "tool_use");
    const final = calls.find((c) => c.name === "antworten");
    if (final) {
      const inp = final.input || {};
      const ids = Array.isArray(inp.offers) ? (inp.offers as string[]).slice(0, 10) : [];
      const offers = ids.map((id) => all.find((d) => norm(d.offerId) === norm(id))).filter(Boolean).map((d) => brief(d as Offer));
      return Response.json({ reply: String(inp.reply || ""), actions: Array.isArray(inp.actions) ? inp.actions.slice(0, 4) : [], offers });
    }
    if (!calls.length) break;
    messages.push({ role: "assistant", content: out.content });
    messages.push({
      role: "user",
      content: calls.map((c) => {
        const a = c.input || {};
        const result = c.name === "angebote_suchen" ? search(all, a) : c.name === "angebot_details" ? detail(all, a.offerId) : c.name === "kennzahlen" ? stats(all) : { fehler: "unbekanntes Werkzeug" };
        return { type: "tool_result", tool_use_id: c.id, content: JSON.stringify(result) };
      }),
    });
  }
  return Response.json({ error: "Die KI ist zu keinem Ergebnis gekommen. Bitte anders formulieren." }, { status: 502 });
};
