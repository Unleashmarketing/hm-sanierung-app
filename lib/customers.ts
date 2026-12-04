import type { Env } from "./auth";

/* Kunden-Grunddaten. Ohne Abhängigkeit zu Aufträgen, damit jobs.ts und kunden.ts beide darauf zugreifen können. */
/* name = Anzeigename: Unternehmen, sonst voller Name der Person. company und person (Ansprechpartner) sind getrennt gespeichert. */
export type CustomerData = { name: string; company?: string; person?: string; salutation?: string; contact?: string; phone?: string; email?: string; address?: string; notes?: string };

const COMPANY_HINT = /\b(gmbh|ag|ug|kg|ohg|gbr|e\.?\s?k\.?|e\.?\s?v\.?|ltd|inc|se|mbh|co\.?|firma|holding|gruppe|verwaltung|hausverwaltung|immobilien|bau|therapiezentrum|praxis|kanzlei|stiftung|gemeinde|stadt)\b|&/i;
/* Freitext (z. B. von Ben oder alten Projekten) grob in Unternehmen oder Person einordnen */
export function splitName(text: string): { company?: string; person?: string; salutation?: string } {
  let t = String(text || "").trim().replace(/\s+/g, " ");
  let salutation: string | undefined;
  const m = t.match(/^(herr|frau)\s+/i);
  if (m) { salutation = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(); t = t.slice(m[0].length); }
  return COMPANY_HINT.test(t) ? { company: t, salutation } : { person: t, salutation };
}
export const displayName = (d: { company?: string; person?: string; name?: string }) => (d.company || "").trim() || (d.person || "").trim() || (d.name || "").trim();
export type Customer = CustomerData & { id: string; created_at: string; updated_at: string; updated_by: string | null };

const SALUTATION = /^(herr|frau|familie|fam\.?|eheleute|hr\.?|fr\.?)\s+/i;
/* Schlüssel zum Wiederfinden: klein geschrieben, ohne Anrede, ohne doppelte Leerzeichen */
export const customerKey = (name: string) =>
  String(name || "").normalize("NFC").trim().replace(/\s+/g, " ").replace(SALUTATION, "").toLocaleLowerCase("de-DE").slice(0, 200);

export const newCustomerId = () => "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const str = (v: unknown, max: number) => (v == null ? undefined : String(v).trim().slice(0, max));
export function cleanCustomer(b: Record<string, unknown>, base: CustomerData): CustomerData {
  const d: CustomerData = { ...base };
  // ältere Datensätze: Ansprechpartner stand in contact
  if (!d.person && d.contact) { d.person = d.contact; }
  delete d.contact;
  for (const k of ["company", "person", "phone", "email", "address"] as const) if (k in b) d[k] = str(b[k], 300) ?? "";
  if ("contact" in b && !("person" in b)) d.person = str(b.contact, 300) ?? "";
  if ("salutation" in b) d.salutation = ["Herr", "Frau"].includes(String(b.salutation)) ? String(b.salutation) : "";
  if ("notes" in b) d.notes = str(b.notes, 10000) ?? "";
  // nur „name“ geschickt (alte Clients, Ben): selbst einordnen
  if ("name" in b && !("company" in b) && !("person" in b)) Object.assign(d, { company: "", person: "" }, splitName(String(b.name || "")));
  d.name = displayName(d);
  if (!d.name) throw new Error("Unternehmen oder Name fehlt");
  return d;
}

type Row = { id: string; data: string; created_at: string; updated_at: string; updated_by: string | null };
export const rowToCustomer = (r: Row): Customer => {
  const d = JSON.parse(r.data) as CustomerData;
  if (!d.person && d.contact) d.person = d.contact;
  if (!d.company && !d.person && d.name) Object.assign(d, splitName(d.name));
  delete d.contact;
  return { ...d, name: displayName(d), id: r.id, created_at: r.created_at, updated_at: r.updated_at, updated_by: r.updated_by };
};

export async function getCustomer(env: Env, id: string): Promise<Customer | null> {
  const r = await env.DB.prepare("SELECT id, data, created_at, updated_at, updated_by FROM customers WHERE id = ?1 AND deleted = 0").bind(id).first<Row>();
  return r ? rowToCustomer(r) : null;
}

export async function loadCustomers(env: Env): Promise<Customer[]> {
  const { results } = await env.DB.prepare("SELECT id, data, created_at, updated_at, updated_by FROM customers WHERE deleted = 0").all<Row>();
  return results.map(rowToCustomer);
}

/* Kunde zum Namen finden oder neu anlegen (für Ben-Anfragen und alte Aufträge mit Freitext-Kunde).
   Kontaktdaten werden bei einem bestehenden Kunden nur ergänzt, nie überschrieben. */
export async function findOrCreateCustomer(env: Env, info: { name: string; company?: string; person?: string; salutation?: string; phone?: string; email?: string; address?: string }, user: string): Promise<string | null> {
  // Freitext einordnen, ausdrückliche Angaben (company/person/salutation) haben Vorrang
  const base = splitName(info.name);
  const split = {
    company: info.company || (base.company && customerKey(base.company) !== customerKey(info.person || "") ? base.company : ""),
    person: info.person || base.person || "",
    salutation: info.salutation || base.salutation,
  };
  if (split.company && split.person && customerKey(split.company) === customerKey(split.person)) split.person = "";
  const keys = [info.name, split.company, split.person].map((x) => customerKey(x || "")).filter(Boolean);
  if (!keys.length) return null;
  const all = await loadCustomers(env);
  // Treffer: gleiches Unternehmen oder gleicher Ansprechpartner/Name (ohne Herr/Frau, Groß-/Kleinschreibung egal)
  const c = all.find((x) => [x.name, x.company, x.person].some((v) => v && keys.includes(customerKey(v))));
  if (c) {
    const add: Partial<CustomerData> = {};
    for (const k of ["phone", "email", "address"] as const) if (!c[k] && info[k]) add[k] = String(info[k]).slice(0, 300);
    if (!c.company && split.company) add.company = split.company;
    if (!c.person && split.person) add.person = split.person;
    if (!c.salutation && split.salutation) add.salutation = split.salutation;
    if (Object.keys(add).length) {
      const { id: _i, created_at: _c, updated_at: _u, updated_by: _b, ...data } = c;
      const nd: CustomerData = { ...data, ...add }; nd.name = displayName(nd);
      await env.DB.prepare("UPDATE customers SET data = ?1, name_key = ?2, updated_at = datetime('now'), updated_by = ?3 WHERE id = ?4").bind(JSON.stringify(nd), customerKey(nd.name), user, c.id).run();
    }
    return c.id;
  }
  const id = newCustomerId();
  const data: CustomerData = { name: "", company: split.company || "", person: split.person || "", salutation: split.salutation || "", phone: info.phone || "", email: info.email || "", address: info.address || "" };
  data.name = displayName(data);
  await env.DB.prepare("INSERT INTO customers (id, name_key, data, updated_by) VALUES (?1, ?2, ?3, ?4)").bind(id, customerKey(data.name), JSON.stringify(data), user).run();
  return id;
}
