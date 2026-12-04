import type { Env } from "../lib/auth";
import { cleanCustomer, customerKey, findOrCreateCustomer, getCustomer, loadCustomers, newCustomerId, type Customer, type CustomerData } from "../lib/customers";
import { loadOffers } from "../lib/offers";
import { COLUMN_LABELS, listJobs, type Job } from "./jobs";
import { invNet, projectOpen } from "./rechnungen";

/* Kundenverwaltung: Kunden mit ihren Projekten, Angeboten, Rechnungen und Dokumenten.
   Status: aktiv (Projekt in Arbeit/Abrechnung), interessent (nur Anfrage/Angebot, nie beauftragt),
   ehemalig (beauftragt, alles erledigt), kontakt (noch nichts). */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };
const bad = (error: string, status = 400) => Response.json({ error }, { status });
const COMMISSIONED = new Set(["arbeit", "abrechnung", "erledigt"]);
const ACTIVE = new Set(["arbeit", "abrechnung"]);
const firstLine = (s: unknown) => String(s ?? "").split("\n").map((x) => x.trim()).find(Boolean) || "";
const r2 = (n: number) => Math.round(n * 100) / 100;

/* Alte Aufträge mit Freitext-Kunde einmalig einem Kunden zuordnen (selbstheilend, läuft bei jedem Abruf kurz mit). */
async function backfill(env: Env, jobs: Job[], user: string) {
  const todo = jobs.filter((j) => !j.customerId && j.customer && j.customer.trim());
  for (const j of todo) {
    const id = await findOrCreateCustomer(env, { name: j.customer!, phone: j.phone, email: j.email, address: j.address }, user);
    if (!id) continue;
    j.customerId = id;
    const c = await getCustomer(env, id);
    await env.DB.prepare("UPDATE jobs SET data = json_set(data, '$.customerId', ?1, '$.customer', ?3) WHERE id = ?2").bind(id, j.id, c?.name ?? j.customer).run();
  }
  return todo.length > 0;
}

type OfferInfo = { key: string; offerId: string; type: string; title: string; brutto: number; done: boolean; savedAt: string; jobId: string | null; jobTitle: string | null };

function build(customers: Customer[], jobs: Job[], offers: Awaited<ReturnType<typeof loadOffers>>) {
  const offerByKey = new Map(offers.map((o) => [o.key, o.draft]));
  const jobOfOffer = new Map<string, Job>();
  for (const j of jobs) for (const k of j.offers || []) if (!jobOfOffer.has(k)) jobOfOffer.set(k, j);
  const keyToCustomer = new Map<string, string>();
  for (const c of customers) for (const v of [c.person, c.company, c.name]) if (v) keyToCustomer.set(customerKey(v), c.id);
  const byCustomer = new Map<string, { jobs: Job[]; offers: OfferInfo[] }>(customers.map((c) => [c.id, { jobs: [], offers: [] }]));
  for (const j of jobs) if (j.customerId && byCustomer.has(j.customerId)) byCustomer.get(j.customerId)!.jobs.push(j);
  const info = (k: string, j: Job | null): OfferInfo | null => {
    const d = offerByKey.get(k); if (!d) return null;
    return { key: k, offerId: String(d.offerId || ""), type: String(d.type || "entr"), title: String(d.event || firstLine(d.recipient) || "Angebot"), brutto: Number(d.totalBrutto) || 0, done: !!d.done, savedAt: String(d.savedAt || ""), jobId: j?.id ?? null, jobTitle: j?.title ?? null };
  };
  // Angebote über verknüpfte Projekte …
  for (const [, g] of byCustomer) for (const j of g.jobs) for (const k of j.offers || []) { const o = info(k, j); if (o && !g.offers.some((x) => x.key === k)) g.offers.push(o); }
  // … und Angebote ohne Projekt, deren Empfänger (erste Zeile) zum Kundennamen passt
  for (const o of offers) {
    if (jobOfOffer.has(o.key)) continue;
    const cid = keyToCustomer.get(customerKey(firstLine(o.draft.recipient)));
    if (cid && byCustomer.has(cid)) { const x = info(o.key, null); if (x) byCustomer.get(cid)!.offers.push(x); }
  }
  return customers.map((c) => {
    const g = byCustomer.get(c.id)!;
    const invoices = g.jobs.flatMap((j) => (j.invoices || []).map((i) => ({ ...i, jobId: j.id, jobTitle: j.title })));
    const status = g.jobs.some((j) => ACTIVE.has(j.status)) ? "aktiv"
      : g.jobs.some((j) => COMMISSIONED.has(j.status)) ? "ehemalig"
      : g.jobs.length || g.offers.length ? "interessent" : "kontakt";
    const last = [c.updated_at, ...g.jobs.map((j) => j.updated_at)].sort().pop() || c.updated_at;
    const stats = {
      projekte: g.jobs.length,
      projekte_offen: g.jobs.filter((j) => j.status !== "erledigt").length,
      neue_anfrage: g.jobs.some((j) => !COMMISSIONED.has(j.status)),
      auftragsvolumen: r2(g.jobs.filter((j) => COMMISSIONED.has(j.status)).reduce((a, j) => a + (Number(j.value) || 0), 0)),
      volumen_offen: r2(g.jobs.filter((j) => j.status !== "erledigt").reduce((a, j) => a + (Number(j.value) || 0), 0)),
      umsatz: r2(invoices.filter((i) => i.status === "bezahlt").reduce((a, i) => a + i.amount, 0)),
      rechnungen_offen: r2(invoices.filter((i) => i.status !== "bezahlt").reduce((a, i) => a + i.amount, 0)),
      offen: r2(g.jobs.reduce((a, j) => a + projectOpen(j), 0)),          // offene Posten netto (beauftragt minus bezahlt)
      bezahlt_netto: r2(invoices.filter((i) => i.status === "bezahlt").reduce((a, i) => a + invNet(i), 0)),
      rechnungen: invoices.length,
      angebote: g.offers.length,
      angebote_summe: r2(g.offers.reduce((a, o) => a + o.brutto, 0)),
      zuletzt: last.replace(" ", "T") + "Z",
    };
    return { customer: c, status, stats, jobs: g.jobs, offers: g.offers, invoices };
  });
}

async function everything(env: Env, user: string) {
  let jobs = await listJobs(env);
  if (await backfill(env, jobs, user)) jobs = await listJobs(env);
  const [customers, offers] = await Promise.all([loadCustomers(env), loadOffers(env)]);
  return build(customers, jobs, offers);
}

export const onList = async ({ env, data }: Ctx) => {
  const all = await everything(env, data.user);
  return Response.json({
    kunden: all.map(({ customer, status, stats }) => ({ ...customer, status, stats }))
      .sort((a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" })),
  });
};

export const onGet = async ({ env, params, data }: Ctx) => {
  const all = await everything(env, data.user);
  const x = all.find((k) => k.customer.id === params.id);
  if (!x) return bad("Kunde nicht gefunden", 404);
  const ids = x.jobs.map((j) => j.id);
  let docs: Record<string, unknown>[] = [];
  if (ids.length) {
    const ph = ids.map((_, i) => "?" + (i + 1)).join(",");
    docs = (await env.DB.prepare(`SELECT id, job_id, name, mime, size, kind, created_at FROM documents WHERE deleted = 0 AND job_id IN (${ph}) ORDER BY created_at DESC`).bind(...ids).all()).results;
  }
  const title = new Map(x.jobs.map((j) => [j.id, j.title]));
  return Response.json({
    kunde: { ...x.customer, status: x.status, stats: x.stats },
    projekte: x.jobs.map((j) => ({ id: j.id, title: j.title, status: j.status, spalte: COLUMN_LABELS[j.status] || j.status, value: Number(j.value) || 0, start: j.start || null, end: j.end || null, address: j.address || "", updated_at: j.updated_at.replace(" ", "T") + "Z",
      offen: projectOpen(j), rechnungen_offen: r2((j.invoices || []).filter((i) => i.status !== "bezahlt").reduce((a, i) => a + i.amount, 0)) }))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    angebote: x.offers,
    rechnungen: x.invoices.sort((a, b) => String(b.date).localeCompare(String(a.date))),
    dokumente: docs.map((d) => ({ ...d, jobTitle: title.get(String(d.job_id)) || "" })),
  });
};

export const onCreate = async ({ request, env, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return bad("Ungültig");
  let d: CustomerData;
  try { d = cleanCustomer(b, { name: "" }); } catch (e) { return bad((e as Error).message); }
  const key = customerKey(d.name);
  const dup = await env.DB.prepare("SELECT id FROM customers WHERE deleted = 0 AND name_key = ?1").bind(key).first<{ id: string }>();
  if (dup && !b.trotzdem) return Response.json({ error: `Es gibt schon einen Kunden „${d.name}“.`, code: "duplicate", id: dup.id }, { status: 409 });
  const id = newCustomerId();
  await env.DB.prepare("INSERT INTO customers (id, name_key, data, updated_by) VALUES (?1, ?2, ?3, ?4)").bind(id, key, JSON.stringify(d), data.user).run();
  return Response.json({ ok: true, id, kunde: { ...d, id } });
};

export const onUpdate = async ({ request, env, params, data }: Ctx) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return bad("Ungültig");
  const c = await getCustomer(env, params.id);
  if (!c) return bad("Kunde nicht gefunden", 404);
  const { id: _i, created_at: _c, updated_at: _u, updated_by: _b, ...base } = c;
  let d: CustomerData;
  try { d = cleanCustomer(b, base); } catch (e) { return bad((e as Error).message); }
  const stmts = [env.DB.prepare("UPDATE customers SET data = ?1, name_key = ?2, updated_at = datetime('now'), updated_by = ?3 WHERE id = ?4").bind(JSON.stringify(d), customerKey(d.name), data.user, c.id)];
  if (d.name !== c.name) stmts.push(env.DB.prepare("UPDATE jobs SET data = json_set(data, '$.customer', ?1) WHERE json_extract(data, '$.customerId') = ?2").bind(d.name, c.id));
  await env.DB.batch(stmts);
  return Response.json({ ok: true });
};

/* Kunde löschen: Projekte bleiben, verlieren nur die Zuordnung (Freitext-Name bleibt sichtbar). */
export const onDelete = async ({ env, params, data }: Ctx) => {
  await env.DB.batch([
    env.DB.prepare("UPDATE customers SET deleted = 1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?1").bind(params.id, data.user),
    env.DB.prepare("UPDATE jobs SET data = json_set(json_remove(data, '$.customerId'), '$.customer', '') WHERE json_extract(data, '$.customerId') = ?1").bind(params.id),
  ]);
  return Response.json({ ok: true });
};

