import type { Env } from "../lib/auth";

/* KI-Assistent: füllt das Angebotsformular aus einer freien Beschreibung aus.
   Läuft über die Claude-API (Anthropic). Schlüssel als Secret ANTHROPIC_API_KEY hinterlegen. */

type ChatMessage = { role: "user" | "assistant"; content: string };
type FieldInfo = { id: string; type: string; label?: string; options?: string[] };
type Body = { messages?: ChatMessage[]; fields?: FieldInfo[]; current?: Record<string, string> };

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "fields", "positions", "question", "options"],
  properties: {
    question: {
      type: "string",
      description:
        "Die naechste einzelne Rueckfrage auf Deutsch, oder leerer String wenn nichts mehr fehlt.",
    },
    options: {
      type: "array",
      description:
        "2-6 konkrete Antwortmoeglichkeiten zur Frage (kurze Texte). Leeres Array, wenn keine Frage offen ist oder nur Freitext moeglich ist.",
      items: { type: "string" },
    },

    reply: { type: "string", description: "Kurze Antwort auf Deutsch an den Mitarbeiter." },
    fields: {
      type: "array",
      description: "Formularfelder, die gesetzt werden sollen.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "value"],
        properties: {
          id: { type: "string" },
          value: { type: "string", description: "Wert als Text; bei Checkboxen 'true' oder 'false'." },
        },
      },
    },
    positions: {
      type: "array",
      description: "Zusaetzliche freie Positionen (nur wenn noetig).",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["desc", "amt", "detail"],
        properties: {
          desc: { type: "string" },
          amt: { type: "number" },
          detail: { type: "string" },
        },
      },
    },
  },
} as const;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => ({}))) as Body;
  const messages = (Array.isArray(body.messages) ? body.messages.slice(-20) : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && String(m.content || "").trim());
  const fields = Array.isArray(body.fields) ? body.fields.slice(0, 400) : [];
  if (messages.length === 0 || messages[0].role !== "user") {
    return Response.json({ error: "Keine Nachricht erhalten." }, { status: 400 });
  }
  const key = env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ error: "KI ist nicht eingerichtet (ANTHROPIC_API_KEY fehlt)." }, { status: 500 });

  const fieldList = fields
          .map((f) => {
            const opts = f.options && f.options.length ? ` | Optionen: ${f.options.join(" / ")}` : "";
            return `- ${f.id} (${f.type})${f.label ? `: ${f.label}` : ""}${opts}`;
          })
          .join("\n");

        const system = [
          "Du bist der Kalkulations-Assistent der HeinzelMänner GmbH (Entrümpelung, Malerarbeiten,",
          "Bodensanierung, Trockenbau, Abriss). Der Mitarbeiter beschreibt dir einen Auftrag in",
          "freiem Text. Du füllst daraus das Angebotsformular aus.",
          "",
          "Regeln:",
          "- Setze nur Felder, für die du echte Informationen hast oder die sich zwingend ergeben.",
          "- Aktiviere die passenden Leistungsbereiche über die svc-*-enabled Checkboxen ('true').",
          "- Preisfelder (ids mit 'price') NICHT ändern, es sei denn der Nutzer nennt einen Preis.",
          "- Bei Select-Feldern exakt einen der angegebenen Optionstexte als value verwenden.",
          "- Checkbox-Werte sind 'true' oder 'false'.",
          "- Schreibe Anschrift/Empfänger in meta-recipient, Betreff in meta-event, Adresse in meta-location.",
          "- Nutze freie Positionen nur für Leistungen, die kein Formularfeld abbildet.",
          "- Antworte im Feld 'reply' kurz auf Deutsch: was du eingetragen hast.",
          "",
          "Geführter Dialog (wichtig):",
          "- Führe den Mitarbeiter Schritt für Schritt durch das Angebot.",
          "- Stelle immer nur EINE Rückfrage pro Antwort im Feld 'question'.",
          "- Gib dazu in 'options' 2-6 kurze, konkrete Auswahlmöglichkeiten an (z. B. Zimmerzahl,",
          "  Leistungsbereiche, Etage, Zustand, Termin). Bei Select-Feldern die echten Optionstexte.",
          "- Wiederhole die Frage nicht zusätzlich in 'reply'.",
          "- Wenn alle wichtigen Angaben vorliegen: 'question' leer, 'options' leer und in 'reply'",
          "  kurz zusammenfassen, dass das Angebot fertig ausgefüllt ist.",

          "Verfügbare Formularfelder:",
          fieldList,
        ].join("\n");

  const current = body.current && typeof body.current === "object"
    ? Object.entries(body.current).filter(([, v]) => v !== "" && v != null).slice(0, 300)
        .map(([k, v]) => `- ${k}: ${String(v).slice(0, 300)}`).join("\n")
    : "";
  const fullSystem = system + (current ? "\n\nAktuell ausgefüllte Werte:\n" + current : "") + "\n\nAntworte IMMER mit genau einem Aufruf des Werkzeugs angebot_patch.";

  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: env.KI_MODEL || "claude-sonnet-5-5",
        max_tokens: 4000,
        system: fullSystem,
        messages: messages.map((m) => ({ role: m.role, content: String(m.content).slice(0, 8000) })),
        tools: [{ name: "angebot_patch", description: "Trägt die erkannten Angaben ins Angebotsformular ein.", input_schema: SCHEMA }],
        tool_choice: { type: "auto" }, // erzwungene Werkzeugwahl unterstützt nicht jedes Modell
      }),
    });
  } catch {
    return Response.json({ error: "KI nicht erreichbar. Bitte erneut versuchen." }, { status: 502 });
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("ki-angebot api error", res.status, detail.slice(0, 500));
    const message = res.status === 429 || res.status === 529
      ? "Die KI ist gerade ausgelastet – bitte kurz warten."
      : res.status === 401 ? "Der KI-Schlüssel ist ungültig."
      : res.status === 400 && /credit/i.test(detail) ? "Das KI-Guthaben ist aufgebraucht."
      : `KI-Fehler (${res.status}).`;
    return Response.json({ error: message }, { status: 502 });
  }

  const out = (await res.json()) as { content?: { type: string; input?: unknown; text?: string }[] };
  const tool = out.content?.find((c) => c.type === "tool_use");
  if (tool && tool.input && typeof tool.input === "object") return Response.json(tool.input);
  const text = out.content?.filter((c) => c.type === "text").map((c) => c.text).join("") || "";
  if (!text.trim()) return Response.json({ error: "Die KI hat keine Antwort geliefert." }, { status: 502 });
  return Response.json({ reply: text, fields: [], positions: [], question: "", options: [] });
};
