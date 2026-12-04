import type { Env } from "./auth";

/* Kunden-Grunddaten. Ohne Abhängigkeit zu Aufträgen, damit jobs.ts und kunden.ts beide darauf zugreifen können. */
export type CustomerData = { name: string; contact?: string; phone?: string; email?: string; address?: string; notes?: string };
export type Customer = CustomerData & { id: string; created_at: string; updated_at: string; updated_by: string | null };

const SALUTATION = /^(herr|frau|familie|fam\.?|eheleute|hr\.?|fr\.?)\s+/i;
/* Schlüssel zum Wiederfinden: klein geschrieben, ohne Anrede, ohne doppelte Leerzeichen */
export const customerKey = (name: string) =>
  String(name || "").normalize("NFC").trim().replace(/\s+/g, " ").replace(SALUTATION, "").toLocaleLowerCase("de-DE").slice(0, 200);

export const newCustomerId = () => "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const str = (v: unknown, max: number) => (v == null ? undefined : String(v).trim().slice(0, max));
export function cleanCustomer(b: Record<string, unknown>, base: CustomerData): CustomerData {
  const d: CustomerData = { ...base };
  for (const k of ["name", "contact", "phone", "email", "address"] as const) if (k in b) d[k] = str(b[k], 300) ?? "";
  if ("notes" in b) d.notes = str(b.notes, 10000) ?? "";
  if (!d.name) throw new Error("Name fehlt");
  return d;
}

type Row = { id: string; data: string; created_at: string; updated_at: string; updated_by: string | null };
export const rowToCustomer = (r: Row): Customer => ({ ...(JSON.parse(r.data) as CustomerData), id: r.id, created_at: r.created_at, updated_at: r.updated_at, updated_by: r.updated_by });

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
export async function findOrCreateCustomer(env: Env, info: { name: string; phone?: string; email?: string; address?: string }, user: string): Promise<string | null> {
  const key = customerKey(info.name);
  if (!key) return null;
  const r = await env.DB.prepare("SELECT id, data, created_at, updated_at, updated_by FROM customers WHERE deleted = 0 AND name_key = ?1 LIMIT 1").bind(key).first<Row>();
  if (r) {
    const c = rowToCustomer(r);
    const add: Partial<CustomerData> = {};
    for (const k of ["phone", "email", "address"] as const) if (!c[k] && info[k]) add[k] = String(info[k]).slice(0, 300);
    if (Object.keys(add).length) {
      const { id: _i, created_at: _c, updated_at: _u, updated_by: _b, ...data } = c;
      await env.DB.prepare("UPDATE customers SET data = ?1, updated_at = datetime('now'), updated_by = ?2 WHERE id = ?3").bind(JSON.stringify({ ...data, ...add }), user, c.id).run();
    }
    return c.id;
  }
  const id = newCustomerId();
  const data: CustomerData = { name: info.name.trim().replace(/\s+/g, " ").slice(0, 300), phone: info.phone || "", email: info.email || "", address: info.address || "" };
  await env.DB.prepare("INSERT INTO customers (id, name_key, data, updated_by) VALUES (?1, ?2, ?3, ?4)").bind(id, key, JSON.stringify(data), user).run();
  return id;
}
