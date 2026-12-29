import type { Env } from "../lib/auth";
import type { Invoice, JobData } from "./jobs";
import { loadSpalten } from "./spalten";

/* Finanzen: alle Rechnungen an einem Ort.
   - Ausgangsrechnungen (an Kunden) liegen wie bisher im Projekt (jobs.data.invoices).
   - Eingangsrechnungen (an uns: Material, Subunternehmer, Entsorgung …) liegen in der Tabelle bills,
     optional mit Projekt.
   Beleg hochladen → KI liest aus, erkennt die Richtung (von uns / an uns) und schlägt ein Projekt vor →
   Mensch prüft im Fenster und bucht. Dateien liegen in KV wie die Projekt-Dokumente; Belege ohne Projekt
   unter dem Platzhalter-Projekt "_belege". */

type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };
const bad = (error: string, status = 400) => Response.json({ error }, { status });
const MAX = 25 * 1024 * 1024;
const NOJOB = "_belege";
const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const r2 = (n: number) => Math.round(n * 100) / 100;
const s = (v: unknown, max = 300) => (v == null ? "" : String(v).trim().slice(0, max));
const ymd = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : "");
const money = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? undefined : r2(Number(v)));
const today = () => new Date().toISOString().slice(0, 10);

export const KATEGORIEN = ["Material", "Subunternehmer", "Entsorgung", "Fahrzeug & Sprit", "Werkzeug & Geräte", "Miete & Büro", "Versicherung & Gebühren", "Personal", "Sonstiges"];

/* Eingangsrechnung, so wie sie gespeichert wird */
export type Bill = {
  partner: string; nr: string; date: string; due: string; net?: number; vat?: number; amount: number;
  cat: string; title: string; status: "offen" | "bezahlt"; paidAt?: string; docId?: string; note?: string; check?: boolean;
};

let ready = false;
async function ensure(env: Env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS bills (id TEXT PRIMARY KEY, job_id TEXT, data TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by TEXT, deleted INTEGER NOT NULL DEFAULT 0)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS bills_job ON bills (deleted, job_id)"),
  ]);
  ready = true;
}

/* Beträge vervollständigen: fehlt netto oder brutto, mit 19 % ergänzen. Steuer = brutto − netto
   (so bleiben 7 %, 0 % und Reverse-Charge-Rechnungen korrekt, wenn beide Beträge da sind). */
function amounts(b: Record<string, unknown>) {
  let net = money(b.net), amount = money(b.amount);
  if (net == null && amount != null) net = r2(amount / 1.19);
  if (amount == null && net != null) amount = r2(net * 1.19);
  return { net, amount: amount ?? 0, vat: net != null && amount != null ? r2(amount - net) : undefined };
}

function cleanBill(b: Record<string, unknown>, base?: Bill): Bill {
  const m = { ...(base || {}), ...b } as Record<string, unknown>;
  const a = amounts(m);
  const status = m.status === "bezahlt" ? "bezahlt" : "offen";
  return {
    partner: s(m.partner, 200), nr: s(m.nr, 80), date: ymd(m.date), due: ymd(m.due), ...a,
    cat: KATEGORIEN.includes(String(m.cat)) ? String(m.cat) : "Sonstiges", title: s(m.title, 200),
    status, paidAt: status === "bezahlt" ? (ymd(m.paidAt) || today()) : undefined,
    docId: s(m.docId, 80) || undefined, note: s(m.note, 1000) || undefined, check: m.check === true ? true : undefined,
  };
}

function cleanInvoice(b: Record<string, unknown>, base?: Invoice): Invoice {
  const m = { ...(base || {}), ...b } as Record<string, unknown>;
  const a = amounts(m);
  const status = m.status === "bezahlt" ? "bezahlt" : "offen";
  return {
    id: s(m.id, 40) || newId("r"), nr: s(m.nr, 80), date: ymd(m.date), due: ymd(m.due), amount: a.amount, net: a.net, vat: a.vat,
    title: s(m.title, 200) || undefined, kind: s(m.kind, 60) || undefined, offerRef: s(m.offerRef, 40) || undefined,
    status, paidAt: status === "bezahlt" ? (ymd(m.paidAt) || today()) : undefined,
    docId: s(m.docId, 80) || undefined, note: s(m.note, 500) || undefined, check: m.check === true ? true : undefined,
  };
}

/* Datei einem anderen Projekt zuordnen (KV-Schlüssel hängt am Projekt) */
async function moveDoc(env: Env, docId: string | undefined, jobId: string, kind: string) {
  if (!docId || !env.FILES) return;
  const d = await env.DB.prepare("SELECT job_id FROM documents WHERE id = ?1").bind(docId).first<{ job_id: string }>();
  if (!d) return;
  const target = jobId || NOJOB;
  if (d.job_id !== target) {
    const buf = await env.FILES.get(`jobs/${d.job_id}/${docId}`, "arrayBuffer");
    if (buf) { await env.FILES.put(`jobs/${target}/${docId}`, buf); await env.FILES.delete(`jobs/${d.job_id}/${docId}`); }
  }
  await env.DB.prepare("UPDATE documents SET job_id = ?1, kind = ?2 WHERE id = ?3").bind(target, kind, docId).run();
}

type JobRow = { id: string; status: string; data: string };
async function jobRows(env: Env) {
  const { results } = await env.DB.prepare("SELECT id, status, data FROM jobs WHERE deleted = 0").all<JobRow>();
  const spalten = await loadSpalten(env), erste = spalten.find((x) => x.key === "anfrage")!;
  return results.map((r) => { const s = spalten.find((x) => x.key === r.status) ?? erste; return { id: r.id, status: s.key, spalte: s.label, art: s.art, d: JSON.parse(r.data) as JobData }; });
}
async function saveJob(env: Env, id: string, d: JobData, user: string) {
  await env.DB.prepare("UPDATE jobs SET data = ?1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?3").bind(JSON.stringify(d), user, id).run();
}

/* ───────── GET /api/finanzen ───────── */
export const onList = async ({ env }: Ctx) => {
  await ensure(env);
  const jobs = await jobRows(env);
  const jt = new Map(jobs.map((j) => [j.id, j]));
  const ausgang = jobs.flatMap((j) => (j.d.invoices || []).map((i) => ({
    dir: "aus", id: i.id, jobId: j.id, partner: j.d.customer || "", customerId: j.d.customerId || "",
    nr: i.nr, date: i.date, due: i.due || "", net: typeof i.net === "number" ? i.net : r2(i.amount / 1.19), vat: i.vat, amount: i.amount,
    cat: i.kind || "Rechnung", title: i.title || "", status: i.status === "bezahlt" ? "bezahlt" : "offen", paidAt: i.paidAt || "",
    docId: i.docId || "", note: i.note || "", check: !!i.check, offerRef: i.offerRef || "",
  })));
  const { results } = await env.DB.prepare("SELECT id, job_id, data, created_at FROM bills WHERE deleted = 0").all<{ id: string; job_id: string | null; data: string; created_at: string }>();
  const eingang = results.map((r) => {
    const b = JSON.parse(r.data) as Bill, j = r.job_id ? jt.get(r.job_id) : undefined;
    return { dir: "ein", id: r.id, jobId: j ? j.id : "", customerId: j?.d.customerId || "", ...b, net: b.net ?? r2(b.amount / 1.19), date: b.date || r.created_at.slice(0, 10), check: !!b.check };
  });
  const projekte = jobs.map((j) => ({ id: j.id, title: j.d.title, customer: j.d.customer || "", status: j.status, art: j.art, statusLabel: j.spalte, value: Number(j.d.value) || 0, address: j.d.address || "", start: j.d.start || "" }));
  return Response.json({ ausgang, eingang, projekte, kategorien: KATEGORIEN });
};

/* ───────── Auslesen ───────── */
function b64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf); let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
const TOOL = {
  name: "beleg_daten",
  description: "Gibt die ausgelesenen Daten des Belegs zurück.",
  input_schema: {
    type: "object",
    properties: {
      ist_rechnung: { type: "boolean", description: "true bei Rechnung, Abschlags-/Schlussrechnung, Gutschrift oder Quittung/Kassenbon" },
      von_uns: { type: "boolean", description: "true, wenn die HeinzelMänner GmbH (HM Sanierung, Leimen) die Rechnung AUSGESTELLT hat (Ausgangsrechnung an einen Kunden). false, wenn sie an die HeinzelMänner gerichtet ist (Eingangsrechnung von Lieferant, Handwerker, Entsorger …)." },
      aussteller: { type: "string", description: "Firma/Name, die die Rechnung ausgestellt hat (ohne Rechtsform-Zusätze wie Abteilung)" },
      empfaenger: { type: "string", description: "Rechnungsempfänger: Firma oder Vor- und Nachname (erste Zeile)" },
      nummer: { type: "string", description: "Rechnungs-/Belegnummer genau wie gedruckt" },
      datum: { type: "string", description: "Rechnungsdatum JJJJ-MM-TT" },
      faellig: { type: "string", description: "Fälligkeitsdatum JJJJ-MM-TT, falls angegeben" },
      zahlungsziel_tage: { type: "integer", description: "z. B. 14 bei „zahlbar innerhalb 14 Tagen“" },
      bereits_bezahlt: { type: "boolean", description: "true, wenn der Beleg zeigt, dass schon bezahlt ist (Kassenbon, „Betrag dankend erhalten“, Kartenzahlung, Lastschrift bereits eingezogen)" },
      art: { type: "string", enum: ["Rechnung", "Abschlagsrechnung", "Schlussrechnung", "Gutschrift", "Quittung"] },
      abschlag_nr: { type: "integer" },
      abschlag_prozent: { type: "number" },
      betreff: { type: "string", description: "kurz, worum es geht, z. B. „Gipskarton und Spachtel“, „Containerstellung 10 m³“, „Umbau Therapiezentrum“" },
      leistungsort: { type: "string", description: "Baustelle/Objektadresse oder Bauvorhaben, falls genannt" },
      angebot: { type: "string", description: "referenzierte Angebotsnummer, z. B. AG-283-2026" },
      kategorie: { type: "string", enum: KATEGORIEN, description: "nur bei Eingangsrechnungen: passende Kostenart" },
      netto: { type: "number", description: "Gesamt netto in Euro" },
      ust: { type: "number", description: "Umsatzsteuer gesamt in Euro (0 bei Reverse Charge/§13b)" },
      brutto: { type: "number", description: "Gesamtbetrag (zu zahlen) in Euro" },
      projekt_id: { type: "string", description: "id des passenden Projekts aus der Liste, NUR wenn Kunde, Adresse, Bauvorhaben oder Angebotsnummer eindeutig passen; sonst weglassen" },
    },
    required: ["ist_rechnung", "von_uns"],
  },
};
type X = {
  ist_rechnung?: boolean; von_uns?: boolean; aussteller?: string; empfaenger?: string; nummer?: string; datum?: string; faellig?: string; zahlungsziel_tage?: number;
  bereits_bezahlt?: boolean; art?: string; abschlag_nr?: number; abschlag_prozent?: number; betreff?: string; leistungsort?: string; angebot?: string;
  kategorie?: string; netto?: number; ust?: number; brutto?: number; projekt_id?: string;
};

async function extract(env: Env, buf: ArrayBuffer, mime: string, projects: string): Promise<{ x: X | null; err: string }> {
  if (!env.ANTHROPIC_API_KEY) return { x: null, err: "kein KI-Schlüssel hinterlegt" };
  const isPdf = mime.includes("pdf");
  const img = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mime);
  if (!isPdf && !img) return { x: null, err: "Dateityp wird nicht ausgelesen (nur PDF und Fotos)" };
  const block = isPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64(buf) } }
    : { type: "image", source: { type: "base64", media_type: mime, data: b64(buf) } };
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: env.KI_MODEL || "claude-sonnet-5-5",
      max_tokens: 1200,
      tools: [TOOL],
      tool_choice: { type: "auto" }, // erzwingen ("tool") unterstützt nicht jedes Modell
      messages: [{ role: "user", content: [block, { type: "text", text:
        "Wir sind die HeinzelMänner GmbH (HM Sanierung, Im Hagen 4, 69181 Leimen; Entrümpelung, Sanierung, Renovierung). " +
        "Lies diesen Beleg aus und rufe genau einmal beleg_daten auf. Beträge in Euro als Zahl, Datum als JJJJ-MM-TT. Nichts erfinden: was nicht im Dokument steht, weglassen.\n\n" +
        "Unsere Projekte (id | Titel | Kunde | Adresse):\n" + projects }] }],
    }),
  });
  if (!res.ok) return { x: null, err: "KI " + res.status + ": " + (await res.text()).slice(0, 200) };
  const j = (await res.json()) as { content?: { type: string; input?: X; text?: string }[] };
  const x = j.content?.find((c) => c.type === "tool_use")?.input;
  if (x) return { x, err: "" };
  // Falls die KI als Text statt über das Werkzeug antwortet: JSON aus dem Text lesen
  const txt = (j.content || []).filter((c) => c.type === "text").map((c) => c.text || "").join("\n");
  const m = txt.match(/\{[\s\S]*\}/);
  if (m) { try { return { x: JSON.parse(m[0]) as X, err: "" }; } catch { /* unten */ } }
  return { x: null, err: "KI hat keine Daten geliefert" };
}

const nrm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/* POST /api/finanzen/auslesen – rohe Datei (Header x-filename, content-type). Legt die Datei ab und liefert einen Vorschlag. */
export const onRead = async ({ request, env, data }: Ctx) => {
  await ensure(env);
  if (!env.FILES) return bad("Dokumentenablage ist nicht eingerichtet.", 503);
  if (Number(request.headers.get("content-length") || 0) > MAX) return bad("Datei zu groß (max. 25 MB)", 413);
  let name = "Beleg.pdf";
  try { name = decodeURIComponent(request.headers.get("x-filename") || name); } catch { /* Standardname */ }
  name = name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 160) || "Beleg.pdf";
  const mime = (request.headers.get("content-type") || "application/pdf").slice(0, 120);
  const buf = await request.arrayBuffer();
  if (!buf.byteLength) return bad("Leere Datei");
  if (buf.byteLength > MAX) return bad("Datei zu groß (max. 25 MB)", 413);

  const docId = newId("d");
  await env.FILES.put(`jobs/${NOJOB}/${docId}`, buf);
  await env.DB.prepare("INSERT INTO documents (id, job_id, name, mime, size, kind, created_by) VALUES (?1, ?2, ?3, ?4, ?5, 'beleg', ?6)").bind(docId, NOJOB, name, mime, buf.byteLength, data.user).run();

  const jobs = await jobRows(env);
  // Neueste zuerst, erledigte nur, wenn nicht zu viele
  const list = jobs.sort((a, b) => (a.art === "fertig" ? 1 : 0) - (b.art === "fertig" ? 1 : 0)).slice(0, 200)
    .map((j) => [j.id, j.d.title, j.d.customer || "", j.d.address || ""].map((v) => String(v).replace(/[|\n]/g, " ").slice(0, 120)).join(" | ")).join("\n");
  let x: X | null = null, err = "";
  try { ({ x, err } = await extract(env, buf, mime, list || "(keine)")); } catch (e) { err = (e as Error).message; }

  const dir = x ? (x.von_uns || /heinzel/i.test(String(x.aussteller || "")) ? "aus" : "ein") : "ein";
  // Projekt: KI-Vorschlag, sonst Angebotsnummer, sonst Kundenname (Ausgang)
  let jobId = x?.projekt_id && jobs.some((j) => j.id === x!.projekt_id) ? x.projekt_id : "";
  if (!jobId && x?.angebot) jobId = jobs.find((j) => (j.d.offers || []).some((k) => k.toLowerCase().startsWith(String(x!.angebot).toLowerCase() + "|")))?.id || "";
  if (!jobId && dir === "aus" && x?.empfaenger) {
    const e = nrm(x.empfaenger), hits = jobs.filter((j) => j.d.customer && j.art !== "fertig" && (nrm(j.d.customer) === e || e.includes(nrm(j.d.customer))));
    if (hits.length === 1) jobId = hits[0].id;
  }
  const brutto = Number(x?.brutto) || undefined, netto = Number(x?.netto) || undefined;
  const date = ymd(x?.datum);
  const due = ymd(x?.faellig) || (date && x?.zahlungsziel_tage ? new Date(new Date(date + "T12:00:00Z").getTime() + x.zahlungsziel_tage * 864e5).toISOString().slice(0, 10) : "");
  const kind = x?.art === "Abschlagsrechnung" && x?.abschlag_nr ? `${x.abschlag_nr}. Abschlagsrechnung` : x?.art || "";
  const vorschlag = {
    dir, jobId, docId, name,
    partner: s(dir === "aus" ? x?.empfaenger : x?.aussteller, 200),
    nr: s(x?.nummer, 80), date, due, net: netto, amount: brutto, vat: Number(x?.ust) || undefined,
    title: s(x?.betreff, 200), kind: s(kind, 60), offerRef: s(x?.angebot, 40), place: s(x?.leistungsort, 200),
    cat: KATEGORIEN.includes(String(x?.kategorie)) ? x!.kategorie : "Sonstiges",
    status: x?.bereits_bezahlt ? "bezahlt" : "offen", paidAt: x?.bereits_bezahlt ? date : "",
    abschlagProzent: Number(x?.abschlag_prozent) || undefined,
    check: !x || !x.ist_rechnung || !(brutto || netto) || !x.nummer,
  };
  return Response.json({ ok: true, ausgelesen: !!x, fehler: err || undefined, vorschlag });
};

/* ───────── POST /api/finanzen/buchen ───────── */
export const onBook = async ({ request, env, data }: Ctx) => {
  await ensure(env);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return bad("Ungültig");
  const jobId = s(b.jobId, 40);
  if (b.dir === "aus") {
    if (!jobId) return bad("Rechnungen an Kunden brauchen ein Projekt.");
    const row = await env.DB.prepare("SELECT data FROM jobs WHERE id = ?1 AND deleted = 0").bind(jobId).first<{ data: string }>();
    if (!row) return bad("Projekt nicht gefunden", 404);
    const job = JSON.parse(row.data) as JobData;
    const inv = cleanInvoice({ ...b, id: undefined });
    job.invoices = [...(job.invoices || []), inv];
    const pct = Number(b.abschlagProzent);
    if (!job.value && pct > 0 && pct <= 100 && inv.net) job.value = r2(inv.net / (pct / 100));
    if (inv.offerRef) {
      const k = await env.DB.prepare("SELECT key FROM offers WHERE deleted = 0 AND lower(key) LIKE lower(?1) LIMIT 1").bind(inv.offerRef + "|%").first<{ key: string }>();
      if (k && !(job.offers || []).includes(k.key)) job.offers = [...(job.offers || []), k.key];
    }
    await saveJob(env, jobId, job, data.user);
    await moveDoc(env, inv.docId, jobId, "rechnung");
    return Response.json({ ok: true, id: inv.id });
  }
  if (jobId && !(await env.DB.prepare("SELECT id FROM jobs WHERE id = ?1 AND deleted = 0").bind(jobId).first())) return bad("Projekt nicht gefunden", 404);
  const bill = cleanBill(b);
  if (!bill.partner && !bill.amount) return bad("Bitte mindestens Lieferant oder Betrag eintragen.");
  const id = newId("b");
  await env.DB.prepare("INSERT INTO bills (id, job_id, data, updated_by) VALUES (?1, ?2, ?3, ?4)").bind(id, jobId || null, JSON.stringify(bill), data.user).run();
  await moveDoc(env, bill.docId, jobId, "eingang");
  return Response.json({ ok: true, id });
};

/* ───────── PATCH / DELETE /api/finanzen/:dir/:id ───────── */
async function findInvoice(env: Env, id: string) {
  for (const j of await jobRows(env)) {
    const i = (j.d.invoices || []).find((x) => x.id === id);
    if (i) return { job: j, inv: i };
  }
  return null;
}

export const onUpdate = async ({ request, env, params, data }: Ctx) => {
  await ensure(env);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return bad("Ungültig");
  if (params.dir === "ein") {
    const row = await env.DB.prepare("SELECT job_id, data FROM bills WHERE id = ?1 AND deleted = 0").bind(params.id).first<{ job_id: string | null; data: string }>();
    if (!row) return bad("Rechnung nicht gefunden", 404);
    const bill = cleanBill(b, JSON.parse(row.data) as Bill);
    let jobId = row.job_id || "";
    if ("jobId" in b) {
      jobId = s(b.jobId, 40);
      if (jobId && !(await env.DB.prepare("SELECT id FROM jobs WHERE id = ?1 AND deleted = 0").bind(jobId).first())) return bad("Projekt nicht gefunden", 404);
    }
    await env.DB.prepare("UPDATE bills SET data = ?1, job_id = ?2, updated_at = datetime('now'), updated_by = ?3 WHERE id = ?4").bind(JSON.stringify(bill), jobId || null, data.user, params.id).run();
    if (jobId !== (row.job_id || "")) await moveDoc(env, bill.docId, jobId, "eingang");
    return Response.json({ ok: true });
  }
  if (params.dir === "aus") {
    const f = await findInvoice(env, params.id);
    if (!f) return bad("Rechnung nicht gefunden", 404);
    const inv = cleanInvoice({ ...b, id: f.inv.id }, f.inv);
    const target = "jobId" in b ? s(b.jobId, 40) : f.job.id;
    if (!target) return bad("Rechnungen an Kunden brauchen ein Projekt.");
    if (target === f.job.id) {
      f.job.d.invoices = (f.job.d.invoices || []).map((x) => (x.id === inv.id ? inv : x));
      await saveJob(env, f.job.id, f.job.d, data.user);
    } else {
      const row = await env.DB.prepare("SELECT data FROM jobs WHERE id = ?1 AND deleted = 0").bind(target).first<{ data: string }>();
      if (!row) return bad("Projekt nicht gefunden", 404);
      const to = JSON.parse(row.data) as JobData;
      to.invoices = [...(to.invoices || []), inv];
      f.job.d.invoices = (f.job.d.invoices || []).filter((x) => x.id !== inv.id);
      await saveJob(env, target, to, data.user);
      await saveJob(env, f.job.id, f.job.d, data.user);
      await moveDoc(env, inv.docId, target, "rechnung");
    }
    return Response.json({ ok: true });
  }
  return bad("Unbekannte Art", 404);
};

export const onDelete = async ({ env, params, data }: Ctx) => {
  await ensure(env);
  if (params.dir === "ein") {
    await env.DB.prepare("UPDATE bills SET deleted = 1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?1").bind(params.id, data.user).run();
    return Response.json({ ok: true });
  }
  if (params.dir === "aus") {
    const f = await findInvoice(env, params.id);
    if (!f) return bad("Rechnung nicht gefunden", 404);
    f.job.d.invoices = (f.job.d.invoices || []).filter((x) => x.id !== params.id);
    await saveJob(env, f.job.id, f.job.d, data.user);
    return Response.json({ ok: true });
  }
  return bad("Unbekannte Art", 404);
};
