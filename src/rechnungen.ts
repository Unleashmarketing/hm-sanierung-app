import type { Env } from "../lib/auth";
import type { Invoice, JobData } from "./jobs";

/* Rechnung als PDF (oder Foto) in ein Projekt ziehen: Datei wird abgelegt, die KI liest Nummer, Datum, Beträge usw. aus,
   daraus entsteht der Rechnungseintrag (Status zunächst „offen“). Ohne KI-Schlüssel wird nur die Datei abgelegt. */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };
const bad = (error: string, status = 400) => Response.json({ error }, { status });
const MAX = 25 * 1024 * 1024;
const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const r2 = (n: number) => Math.round(n * 100) / 100;

function b64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf); let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const TOOL = {
  name: "rechnung_daten",
  description: "Gibt die Daten der Rechnung zurück.",
  input_schema: {
    type: "object",
    properties: {
      ist_rechnung: { type: "boolean", description: "true, wenn das Dokument eine Rechnung, Abschlags-/Schlussrechnung oder Gutschrift ist" },
      nummer: { type: "string", description: "Rechnungsnummer genau wie gedruckt" },
      datum: { type: "string", description: "Rechnungsdatum als JJJJ-MM-TT" },
      art: { type: "string", enum: ["Rechnung", "Abschlagsrechnung", "Schlussrechnung", "Gutschrift"] },
      abschlag_nr: { type: "integer", description: "z. B. 1 bei „1. Abschlagsrechnung“" },
      abschlag_prozent: { type: "number", description: "Prozentsatz, falls angegeben (z. B. 30)" },
      betreff: { type: "string", description: "kurzer Betreff/Bauvorhaben, z. B. „Umbau Therapiezentrum“" },
      angebot: { type: "string", description: "referenzierte Angebotsnummer, z. B. AG-283-2026" },
      empfaenger: { type: "string", description: "Rechnungsempfänger (erste Zeile)" },
      netto: { type: "number", description: "Gesamtbetrag netto in Euro" },
      ust: { type: "number", description: "Umsatzsteuer-Betrag in Euro" },
      brutto: { type: "number", description: "Gesamtbetrag brutto (zu zahlen) in Euro" },
      zahlungsziel_tage: { type: "integer", description: "z. B. 7 bei „zahlbar innerhalb 7 Tagen“" },
    },
    required: ["ist_rechnung"],
  },
};

type Extract = { ist_rechnung?: boolean; nummer?: string; datum?: string; art?: string; abschlag_nr?: number; abschlag_prozent?: number; betreff?: string; angebot?: string; empfaenger?: string; netto?: number; ust?: number; brutto?: number; zahlungsziel_tage?: number };

let lastError = "";
async function extract(env: Env, buf: ArrayBuffer, mime: string): Promise<Extract | null> {
  lastError = "";
  if (!env.ANTHROPIC_API_KEY) { lastError = "kein KI-Schlüssel"; return null; }
  const isPdf = mime.includes("pdf");
  const img = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mime);
  if (!isPdf && !img) { lastError = "Dateityp wird nicht ausgelesen"; return null; }
  const block = isPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64(buf) } }
    : { type: "image", source: { type: "base64", media_type: mime, data: b64(buf) } };
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: env.KI_MODEL || "claude-sonnet-5-5",
      max_tokens: 800,
      tools: [TOOL],
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: [block, { type: "text", text: "Lies diese Rechnung aus und rufe dafür genau einmal das Werkzeug rechnung_daten auf (Beträge in Euro als Zahl, Datum als JJJJ-MM-TT). Nichts erfinden: Felder, die nicht im Dokument stehen, weglassen." }] }],
    }),
  });
  if (!res.ok) { lastError = "KI " + res.status + ": " + (await res.text()).slice(0, 300); return null; }
  const j = (await res.json()) as { content?: { type: string; input?: Extract; text?: string }[] };
  const tool = j.content?.find((c) => c.type === "tool_use")?.input;
  if (tool) return tool;
  // Fallback: JSON im Text
  const txt = (j.content || []).filter((c) => c.type === "text").map((c) => c.text || "").join("\n");
  const m = txt.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]) as Extract; } catch { /* unten */ } }
  lastError = "KI hat keine Daten geliefert";
  return null;
}

/* Offener Betrag eines Projekts (netto): beauftragte Projekte (Spalte zählt als laufend oder fertig, z. B. In Arbeit, Abrechnung, Erledigt) sind offen in Höhe
   von Auftragswert (bzw. höher berechnetem Betrag) minus bezahlter Rechnungen. Sonst nur unbezahlte Rechnungen. */
export const invNet = (i: Invoice) => (typeof i.net === "number" ? i.net : i.amount / 1.19);
export function projectOpen(j: { art: string; value?: number; invoices?: Invoice[] }) {
  const inv = j.invoices || [];
  const billed = inv.reduce((a, i) => a + invNet(i), 0), paid = inv.filter((i) => i.status === "bezahlt").reduce((a, i) => a + invNet(i), 0);
  if (j.art !== "vor") return r2(Math.max(0, Math.max(Number(j.value) || 0, billed) - paid));
  return r2(billed - paid);
}

export const onUpload = async ({ request, env, params, data }: Ctx) => {
  if (!env.FILES) return bad("Dokumentenablage ist nicht eingerichtet.", 503);
  const row = await env.DB.prepare("SELECT data FROM jobs WHERE id = ?1 AND deleted = 0").bind(params.id).first<{ data: string }>();
  if (!row) return bad("Projekt nicht gefunden", 404);
  if (Number(request.headers.get("content-length") || 0) > MAX) return bad("Datei zu groß (max. 25 MB)", 413);
  let name = "Rechnung.pdf";
  try { name = decodeURIComponent(request.headers.get("x-filename") || name); } catch { /* Standardname */ }
  name = name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 160) || "Rechnung.pdf";
  const mime = (request.headers.get("content-type") || "application/pdf").slice(0, 120);
  const buf = await request.arrayBuffer();
  if (!buf.byteLength) return bad("Leere Datei");
  if (buf.byteLength > MAX) return bad("Datei zu groß (max. 25 MB)", 413);

  const docId = newId("d");
  await env.FILES.put(`jobs/${params.id}/${docId}`, buf);
  await env.DB.prepare("INSERT INTO documents (id, job_id, name, mime, size, kind, created_by) VALUES (?1, ?2, ?3, ?4, ?5, 'rechnung', ?6)").bind(docId, params.id, name, mime, buf.byteLength, data.user).run();

  let x: Extract | null = null;
  try { x = await extract(env, buf, mime); } catch (e) { x = null; lastError = (e as Error).message; }
  const brutto = Number(x?.brutto) || 0, netto = Number(x?.netto) || (brutto ? brutto / 1.19 : 0);
  const due = x?.datum && x?.zahlungsziel_tage ? new Date(new Date(x.datum + "T12:00:00Z").getTime() + x.zahlungsziel_tage * 864e5).toISOString().slice(0, 10) : "";
  const kind = x?.art === "Abschlagsrechnung" && x?.abschlag_nr ? `${x.abschlag_nr}. Abschlagsrechnung` : x?.art || "";
  const inv: Invoice = {
    id: newId("r"), nr: String(x?.nummer || "").slice(0, 80), date: /^\d{4}-\d{2}-\d{2}$/.test(String(x?.datum)) ? String(x!.datum) : "",
    amount: r2(brutto || netto * 1.19), net: netto ? r2(netto) : undefined, vat: netto ? r2(Number(x?.ust) || (brutto ? brutto - netto : netto * 0.19)) : undefined,
    title: String(x?.betreff || "").slice(0, 200), kind: kind.slice(0, 60), offerRef: String(x?.angebot || "").slice(0, 40), due,
    status: "offen", docId, check: !x || !x.ist_rechnung || !brutto || !x.nummer,
  };
  const job = JSON.parse(row.data) as JobData;
  job.invoices = [...(job.invoices || []), inv];
  // Abschlag mit Prozentangabe und noch kein Auftragswert: Wert aus dem Abschlag hochrechnen
  if (!job.value && x?.abschlag_prozent && x.abschlag_prozent > 0 && x.abschlag_prozent <= 100 && netto) job.value = r2(netto / (x.abschlag_prozent / 100));
  // referenziertes Angebot mit dem Projekt verknüpfen, falls es existiert und noch fehlt
  if (inv.offerRef) {
    const k = await env.DB.prepare("SELECT key FROM offers WHERE deleted = 0 AND lower(key) LIKE lower(?1) LIMIT 1").bind(inv.offerRef + "|%").first<{ key: string }>();
    if (k && !(job.offers || []).includes(k.key)) job.offers = [...(job.offers || []), k.key];
  }
  await env.DB.prepare("UPDATE jobs SET data = ?1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?3").bind(JSON.stringify(job), data.user, params.id).run();
  return Response.json({ ok: true, invoice: inv, ausgelesen: !!x, fehler: x ? undefined : lastError, value: job.value ?? null });
};
