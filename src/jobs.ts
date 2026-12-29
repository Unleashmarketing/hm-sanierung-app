import { seesFinance, type Env } from "../lib/auth";
import { notify } from "./notify";
import { findOrCreateCustomer, getCustomer } from "../lib/customers";
import { findSpalte, loadSpalten, type Art, type Spalte } from "./spalten";

/* Aufträge für das Projekte-Board, mit Rechnungen, Notizen und Dokumenten (Cloudflare KV). */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };

export type Invoice = {
  id: string; nr: string; date: string; amount: number; status: string; docId?: string; note?: string;
  net?: number; vat?: number; title?: string; kind?: string; offerRef?: string; due?: string; paidAt?: string; check?: boolean;
};
export type JobData = {
  title: string; customerId?: string; customer?: string; phone?: string; email?: string; address?: string; notes?: string;
  offers?: string[]; invoices?: Invoice[]; source?: string; due?: string; value?: number;
  start?: string; end?: string; // Zeitraum JJJJ-MM-TT (Blocker im Kalender); due = altes Einzeldatum
};
export type Job = JobData & { id: string; status: string; spalte: string; art: Art; sort: number; created_at: string; updated_at: string; updated_by: string | null; docs?: Doc[] };
type Doc = { id: string; name: string; mime: string | null; size: number | null; kind: string; created_at: string; created_by: string | null };

const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const s = (v: unknown, max = 500) => (v == null ? undefined : String(v).trim().slice(0, max));

function cleanData(b: Record<string, unknown>, base: JobData): JobData {
  const d: JobData = { ...base };
  for (const k of ["title", "customer", "phone", "email", "address", "source", "due"] as const) if (k in b) d[k] = s(b[k], 300) ?? "";
  if ("notes" in b) d.notes = s(b.notes, 20000) ?? "";
  if ("customerId" in b) d.customerId = s(b.customerId, 40) || undefined;
  else if ("customer" in b && b.customer !== base.customer) d.customerId = undefined; // Freitext geändert → neu zuordnen
  const ymd = (v: unknown) => (String(v ?? "").match(/^\d{4}-\d{2}-\d{2}/) || [""])[0];
  if ("start" in b) d.start = ymd(b.start);
  if ("end" in b) d.end = ymd(b.end);
  if ("due" in b && !("start" in b) && !d.start) d.start = d.end = ymd(b.due); // altes Feld: Einzeltermin
  if (d.start && !d.end) d.end = d.start;
  if (!d.start && d.end) d.start = d.end;
  if (d.start && d.end && d.end < d.start) [d.start, d.end] = [d.end, d.start];
  if ("value" in b) d.value = Number(b.value) || 0;
  if ("offers" in b) d.offers = Array.isArray(b.offers) ? [...new Set(b.offers.map((x) => String(x).slice(0, 80)))].slice(0, 50) : [];
  if ("invoices" in b && Array.isArray(b.invoices)) {
    d.invoices = b.invoices.slice(0, 100).map((x) => {
      const i = x as Record<string, unknown>;
      const money = (v: unknown) => (v == null || v === "" ? undefined : Math.round((Number(v) || 0) * 100) / 100);
      const status = i.status === "bezahlt" ? "bezahlt" : "offen";
      return { id: s(i.id, 40) || newId("r"), nr: s(i.nr, 80) || "", date: s(i.date, 20) || "", amount: money(i.amount) ?? 0, status, docId: s(i.docId, 80), note: s(i.note, 500),
        net: money(i.net), vat: money(i.vat), title: s(i.title, 200), kind: s(i.kind, 60), offerRef: s(i.offerRef, 40), due: s(i.due, 20),
        paidAt: status === "bezahlt" ? (s(i.paidAt, 20) || new Date().toISOString().slice(0, 10)) : undefined, check: i.check === true ? true : undefined };
    });
  }
  if (!d.title) throw new Error("title fehlt");
  return d;
}

async function rowToJob(env: Env, r: { id: string; status: string; sort: number; data: string; created_at: string; updated_at: string; updated_by: string | null }, spalten: Spalte[], withDocs: boolean): Promise<Job> {
  const parsed = JSON.parse(r.data) as JobData;
  if (!parsed.start && parsed.due) { parsed.start = parsed.due; parsed.end = parsed.end || parsed.due; }
  const sp = spalten.find((x) => x.key === r.status) ?? spalten.find((x) => x.key === "anfrage")!; // unbekannte Spalte: Projekt nie unsichtbar werden lassen
  const job: Job = { ...parsed, id: r.id, status: sp.key, spalte: sp.label, art: sp.art, sort: r.sort, created_at: r.created_at, updated_at: r.updated_at, updated_by: r.updated_by };
  if (withDocs) {
    const { results } = await env.DB.prepare("SELECT id, name, mime, size, kind, created_at, created_by FROM documents WHERE job_id = ?1 AND deleted = 0 ORDER BY created_at DESC").bind(r.id).all<Doc>();
    job.docs = results;
  }
  return job;
}

export async function listJobs(env: Env, cols?: Spalte[]): Promise<Job[]> {
  const spalten = cols ?? (await loadSpalten(env));
  const { results } = await env.DB.prepare("SELECT id, status, sort, data, created_at, updated_at, updated_by FROM jobs WHERE deleted = 0 ORDER BY sort ASC, created_at DESC").all<{ id: string; status: string; sort: number; data: string; created_at: string; updated_at: string; updated_by: string | null }>();
  const docs = await env.DB.prepare("SELECT job_id, COUNT(*) AS n FROM documents WHERE deleted = 0 GROUP BY job_id").all<{ job_id: string; n: number }>();
  const dc = new Map(docs.results.map((x) => [x.job_id, x.n]));
  return Promise.all(results.map(async (r) => ({ ...(await rowToJob(env, r, spalten, false)), docCount: dc.get(r.id) || 0 } as Job)));
}

export const onList = async ({ env }: Ctx) => {
  const columns = await loadSpalten(env);
  return Response.json({ columns, jobs: await listJobs(env, columns) });
};

export const onGet = async ({ env, params }: Ctx) => {
  const r = await env.DB.prepare("SELECT id, status, sort, data, created_at, updated_at, updated_by FROM jobs WHERE id = ?1 AND deleted = 0").bind(params.id).first<{ id: string; status: string; sort: number; data: string; created_at: string; updated_at: string; updated_by: string | null }>();
  if (!r) return Response.json({ error: "Auftrag nicht gefunden" }, { status: 404 });
  const job = await rowToJob(env, r, await loadSpalten(env), true) as Job & { kunde?: unknown };
  if (job.customerId) {
    const c = await getCustomer(env, job.customerId);
    if (c) job.kunde = { id: c.id, name: c.name, company: c.company || "", person: c.person || "", salutation: c.salutation || "", phone: c.phone || "", email: c.email || "", address: c.address || "" };
  }
  return Response.json({ job });
};

/* Kunde zuordnen: gewählter Kunde (customerId) oder per Name finden/anlegen. job.customer bleibt als Anzeigename erhalten. */
type Hints = { company?: string; person?: string; salutation?: string };
const hintsOf = (b: Record<string, unknown>): Hints => ({
  company: b.company ? String(b.company).trim().slice(0, 300) : undefined,
  person: (b.person || b.contact_person) ? String(b.person || b.contact_person).trim().slice(0, 300) : undefined,
  salutation: ["Herr", "Frau"].includes(String(b.salutation)) ? String(b.salutation) : undefined,
});
export async function linkCustomer(env: Env, d: JobData, user: string, hints: Hints = {}) {
  if (d.customerId) {
    const c = await getCustomer(env, d.customerId);
    if (c) { d.customer = c.name; return; }
    d.customerId = undefined;
  }
  if ((d.customer && d.customer.trim()) || hints.company || hints.person) {
    d.customerId = (await findOrCreateCustomer(env, { name: d.customer || hints.company || hints.person || "", ...hints, phone: d.phone, email: d.email, address: d.address }, user)) || undefined;
    if (d.customerId) { const c = await getCustomer(env, d.customerId); if (c) d.customer = c.name; }
  }
}

export async function createJob(env: Env, b: Record<string, unknown>, user: string) {
  const data = cleanData(b, { title: "" });
  await linkCustomer(env, data, user, hintsOf(b));
  const status = findSpalte(await loadSpalten(env), b.status)?.key ?? "anfrage";
  const id = newId("j");
  await env.DB.prepare("INSERT INTO jobs (id, status, sort, data, updated_by) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id, status, -Date.now(), JSON.stringify(data), user).run();
  return id;
}

export const onCreate = async ({ request, env, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ error: "Ungültig" }, { status: 400 });
  try {
    const id = await createJob(env, b, data.user);
    if (data.uid === "ben") {
      const { results } = await env.DB.prepare("SELECT uid FROM users WHERE system = 0").all<{ uid: string }>();
      await notify(env, results.map((u) => ({ uid: u.uid, kind: "auftrag", actor: "ben", text: `Neue Anfrage von Ben: ${String(b.title || "Auftrag").slice(0, 200)}`, link: `/projekte.html?auftrag=${id}` })));
    }
    return Response.json({ ok: true, id });
  }
  catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
};

export const onUpdate = async ({ request, env, params, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ error: "Ungültig" }, { status: 400 });
  const r = await env.DB.prepare("SELECT data FROM jobs WHERE id = ?1 AND deleted = 0").bind(params.id).first<{ data: string }>();
  if (!r) return Response.json({ error: "Auftrag nicht gefunden" }, { status: 404 });
  let d: JobData;
  try { d = cleanData(b, JSON.parse(r.data)); } catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
  if ("customerId" in b || "customer" in b || "company" in b || "person" in b) await linkCustomer(env, d, data.user, hintsOf(b));
  let status: string | undefined;
  if ("status" in b) {
    const spalten = await loadSpalten(env);
    status = findSpalte(spalten, b.status)?.key;
    if (!status) return Response.json({ error: "status: " + spalten.map((x) => `${x.key} (${x.label})`).join(", ") }, { status: 400 });
  }
  const sort = "sort" in b && Number.isFinite(Number(b.sort)) ? Number(b.sort) : undefined;
  await env.DB.prepare("UPDATE jobs SET data = ?1, status = COALESCE(?2, status), sort = COALESCE(?3, sort), updated_at = datetime('now'), updated_by = ?4 WHERE id = ?5")
    .bind(JSON.stringify(d), status ?? null, sort ?? null, data.user, params.id).run();
  return Response.json({ ok: true });
};

export const onDelete = async ({ env, params, data }: Ctx) => {
  await env.DB.prepare("UPDATE jobs SET deleted = 1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?1").bind(params.id, data.user).run();
  return Response.json({ ok: true });
};

/* Dokumente: Upload als rohe Datei (Header x-filename, x-kind), gespeichert in KV */
const MAX_DOC = 25 * 1024 * 1024;
export const onUpload = async ({ request, env, params, data }: Ctx) => {
  if (!env.FILES) return Response.json({ error: "Dokumentenablage ist nicht eingerichtet." }, { status: 503 });
  const job = await env.DB.prepare("SELECT id FROM jobs WHERE id = ?1 AND deleted = 0").bind(params.id).first();
  if (!job) return Response.json({ error: "Auftrag nicht gefunden" }, { status: 404 });
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_DOC) return Response.json({ error: "Datei zu groß (max. 25 MB)" }, { status: 413 });
  let name = "Dokument";
  try { name = decodeURIComponent(request.headers.get("x-filename") || "Dokument"); } catch { /* Standardname */ }
  name = name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 160) || "Dokument";
  const kind = ["dokument", "rechnung", "foto"].includes(String(request.headers.get("x-kind"))) ? String(request.headers.get("x-kind")) : "dokument";
  const mime = (request.headers.get("content-type") || "application/octet-stream").slice(0, 120);
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_DOC) return Response.json({ error: "Datei zu groß (max. 25 MB)" }, { status: 413 });
  if (!body.byteLength) return Response.json({ error: "Leere Datei" }, { status: 400 });
  const id = newId("d");
  await env.FILES.put(`jobs/${params.id}/${id}`, body);
  await env.DB.prepare("INSERT INTO documents (id, job_id, name, mime, size, kind, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)").bind(id, params.id, name, mime, body.byteLength, kind, data.user).run();
  return Response.json({ ok: true, id, name });
};

export const onDownload = async ({ env, params, request, data }: Ctx) => {
  if (!env.FILES) return Response.json({ error: "Dokumentenablage ist nicht eingerichtet." }, { status: 503 });
  const d = await env.DB.prepare("SELECT id, job_id, name, mime FROM documents WHERE id = ?1 AND deleted = 0").bind(params.id).first<{ id: string; job_id: string; name: string; mime: string | null }>();
  // Belege ohne Projekt (siehe finanzen.ts) gehören zu den Finanzen
  if (!d || (d.job_id === "_belege" && !seesFinance(data.uid))) return new Response("Nicht gefunden", { status: 404 });
  const obj = await env.FILES.get(`jobs/${d.job_id}/${d.id}`, "stream");
  if (!obj) return new Response("Nicht gefunden", { status: 404 });
  const inline = new URL(request.url).searchParams.get("ansehen") === "1";
  const safe = d.name.replace(/"/g, "'");
  return new Response(obj, { headers: {
    "content-type": d.mime || "application/octet-stream",
    "content-disposition": `${inline ? "inline" : "attachment"}; filename="${safe.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(d.name)}`,
    "x-content-type-options": "nosniff",
    "content-security-policy": "sandbox",
  } });
};

export const onDocDelete = async ({ env, params, data }: Ctx) => {
  await env.DB.prepare("UPDATE documents SET deleted = 1 WHERE id = ?1").bind(params.id).run();
  void data;
  return Response.json({ ok: true });
};
