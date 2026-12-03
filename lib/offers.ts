/* Angebote serverseitig anlegen und ändern (für Ben und den Assistenten).
   Gleiche Logik wie früher im Lovable-Connector, jetzt mit der Hub-Datenbank. */
import type { Env } from "./auth";
import type { Draft, Position, Settings, Category } from "./types";
import { allCategories } from "./types";
import { autoGreeting } from "./pdf";

/* Spiegel von PRICE_DEFAULTS in public/config.js */
export const PRICE_DEFAULTS: Record<string, number> = {
  entr_rate_m3: 45, entr_elektro_mittel: 60, entr_elektro_viel: 140,
  maler_wand: 10, maler_decke: 11, maler_vorb_spachteln: 5, maler_vorb_tapete: 6,
  maler_farbe_bunt: 2.5, maler_farbe_edel: 4, maler_tuer: 38, maler_heizk: 42,
  boden_raus: 12, boden_estrich_raus: 34, boden_ausgleich: 14, boden_sockel: 7,
  boden_vinyl: 42, boden_laminat: 38, boden_designboden: 58, boden_parkett: 78, boden_fliesen: 68,
  trocken_wand_doppelt: 75, trocken_wand_einfach: 52, trocken_abbruch: 32, trocken_decke: 65, trocken_tuer: 195,
  abriss_innenwand: 42, abriss_boden: 48, abriss_fliesen: 22, abriss_bad: 720, abriss_kueche: 480,
  abriss_zarge: 35, abriss_heizk: 65, abriss_container_7: 420, abriss_container_10: 540, abriss_container_10x2: 980,
  log_anfahrt_incl_km: 15, log_anfahrt_base: 30, log_anfahrt_per_km: 1.2,
  log_tragweg_incl: 25, log_tragweg_per_m: 1.5, log_halteverbot: 95,
  kon_psa_standard: 90, kon_psa_erweitert: 380, kon_eilfall_pct: 20, kon_wochenende_pct: 12,
  kon_min_auftrag: 590, kon_mwst_pct: 19,
  bad_komplett_base: 8500, bad_komplett_basic: 750, bad_komplett_comfort: 1050, bad_komplett_premium: 1450,
  bad_dusche_base: 2800, bad_dusche_basic: 650, bad_dusche_comfort: 850, bad_dusche_premium: 1150,
  bad_barriere_base: 12000, bad_barriere_basic: 900, bad_barriere_comfort: 1200, bad_barriere_premium: 1600,
  bad_gaeste_base: 3500, bad_gaeste_basic: 700, bad_gaeste_comfort: 950, bad_gaeste_premium: 1300,
  bad_x_fbh: 95, bad_x_leitungen: 1400, bad_x_elektro: 950, bad_x_wanne_dusche: 1800, bad_x_heizkoerper: 650,
  bad_x_decke_led: 85, bad_x_fenster: 1100, bad_x_tuer: 590, bad_x_spiegel: 480,
};
export const COMPANY_DEFAULTS: Record<string, string> = {
  name: "HeinzelMänner GmbH", strasse: "Im Hagen 4", plzOrt: "69181 Leimen", tel: "06224 / 925 67 00",
  mobil: "0162 6151832", email: "info@hm-sanierung.com", geschaeftsfuehrer: "Sascha Heck", ustid: "DE 192 272 349", logo: "HM Logo.png",
};

export async function loadSettings(env: Env): Promise<Settings> {
  const row = await env.DB.prepare("SELECT data FROM settings WHERE id = 1").first<{ data: string }>();
  const raw = row ? (JSON.parse(row.data) as Partial<Settings>) : {};
  return {
    prices: { ...PRICE_DEFAULTS, ...(raw.prices || {}) },
    company: { ...COMPANY_DEFAULTS, ...(raw.company || {}) },
    categories: Array.isArray(raw.categories) ? raw.categories : [],
  };
}
export async function saveCategories(env: Env, s: Settings, user: string) {
  const row = await env.DB.prepare("SELECT data FROM settings WHERE id = 1").first<{ data: string }>();
  const raw = row ? JSON.parse(row.data) : {};
  raw.categories = s.categories;
  await env.DB.prepare("UPDATE settings SET data = ?1, updated_at = datetime('now'), updated_by = ?2 WHERE id = 1").bind(JSON.stringify(raw), user).run();
}

export type OfferRow = { key: string; draft: Draft };
export async function loadOffers(env: Env): Promise<OfferRow[]> {
  const { results } = await env.DB.prepare("SELECT key, data FROM offers WHERE deleted = 0 ORDER BY sort ASC").all<{ key: string; data: string }>();
  return results.map((r) => ({ key: r.key, draft: JSON.parse(r.data) as Draft }));
}
export const offerKey = (d: Draft) => String(d.offerId || "") + "|" + String(d.type || "entr");
export async function saveOffer(env: Env, d: Draft, user: string) {
  await env.DB.prepare(
    "INSERT INTO offers (key, data, sort, deleted, updated_by) VALUES (?1, ?2, ?3, 0, ?4) " +
    "ON CONFLICT(key) DO UPDATE SET data = excluded.data, deleted = 0, updated_at = datetime('now'), updated_by = excluded.updated_by"
  ).bind(offerKey(d), JSON.stringify(d), -Date.now(), user).run();
}
export function findOffer(rows: OfferRow[], nr: string): OfferRow | undefined {
  const q = nr.trim().toLowerCase();
  return rows.find((r) => String(r.draft.offerId || "").toLowerCase() === q);
}

/* Nächste freie Angebotsnummer, Zähler wird dabei hochgesetzt. */
export async function nextOfferId(env: Env, rows: OfferRow[]): Promise<string> {
  const year = new Date().getFullYear();
  const used = new Set(rows.map((r) => String(r.draft.offerId || "").toLowerCase()));
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k = 'lastId'").first<{ v: string }>();
  let n = Number(row?.v ?? 100) + 1;
  const id = (k: number) => "AG-" + String(k).padStart(3, "0") + "-" + year;
  while (used.has(id(n).toLowerCase())) n++;
  await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('lastId', ?1) ON CONFLICT(k) DO UPDATE SET v = CAST(MAX(CAST(v AS INTEGER), CAST(excluded.v AS INTEGER)) AS TEXT)").bind(String(n)).run();
  return id(n);
}

export function calcTotals(positions: { amt: number }[], prices: Record<string, number>) {
  const mwstPct = (prices.kon_mwst_pct ?? 19) / 100;
  const sum = positions.reduce((s, p) => s + p.amt, 0);
  let netto = sum, mindestAusgleich = 0;
  const minNetto = (prices.kon_min_auftrag ?? 0) / (1 + mwstPct);
  if (sum > 0 && netto < minNetto) { mindestAusgleich = minNetto - netto; netto = minNetto; }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { summePositionen: r(sum), mindestauftragAusgleich: r(mindestAusgleich), netto: r(netto), mwstProzent: prices.kon_mwst_pct ?? 19, mwst: r(netto * mwstPct), brutto: r(netto * (1 + mwstPct)) };
}

export type PositionInput = { beschreibung: string; details?: string; menge: number; einheit: string; einzelpreis: number; kategorie?: string };

export function validatePositions(input: unknown): PositionInput[] {
  if (!Array.isArray(input) || !input.length || input.length > 200) throw new Error("positionen: 1 bis 200 Einträge nötig");
  return input.map((p, i) => {
    const o = p as Record<string, unknown>;
    const menge = Number(o.menge), ep = Number(o.einzelpreis);
    if (!String(o.beschreibung || "").trim()) throw new Error(`Position ${i + 1}: beschreibung fehlt`);
    if (!(menge > 0)) throw new Error(`Position ${i + 1}: menge muss > 0 sein`);
    if (!(ep >= 0)) throw new Error(`Position ${i + 1}: einzelpreis fehlt`);
    return { beschreibung: String(o.beschreibung).trim(), details: o.details ? String(o.details) : "", menge, einheit: String(o.einheit || "psch"), einzelpreis: ep, kategorie: o.kategorie ? String(o.kategorie) : "" };
  });
}

export function buildPositions(input: PositionInput[], s: Settings): { positions: Position[]; changed: boolean } {
  let changed = false;
  const positions = input.map((p) => {
    let categoryId = "";
    const k = (p.kategorie ?? "").trim();
    if (k) {
      const found = allCategories(s).find((c) => c.id === k || c.label.toLowerCase() === k.toLowerCase());
      if (found) categoryId = found.id;
      else { const cat = { id: "custom_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), label: k }; s.categories.push(cat); categoryId = cat.id; changed = true; }
    }
    const amt = Math.round(p.menge * p.einzelpreis * 100) / 100;
    return { desc: p.beschreibung, detail: p.details ?? "", qty: p.menge, unit: p.einheit, ep: p.einzelpreis, amt, categoryId };
  });
  const order = allCategories(s).map((c) => c.id);
  const rank = (id: string) => (id === "" ? order.length : order.indexOf(id));
  const sorted = positions.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p.categoryId) - rank(b.p.categoryId) || a.i - b.i).map((x) => x.p);
  return { positions: sorted, changed };
}

export const savedAtNow = () => new Date().toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" });

export function summarize(d: Draft) {
  return {
    angebotsnummer: String(d.offerId ?? ""), key: offerKey(d), art: d.type === "bad" ? "Badsanierung" : "Entrümpelung/Sanierung",
    titel: String(d.event ?? ""), objekt: String(d.location ?? ""), empfaenger: String(d.recipient ?? ""),
    bruttoSumme: typeof d.totalBrutto === "number" ? Math.round(d.totalBrutto * 100) / 100 : null,
    erledigt: !!d.done, gespeichert: String(d.savedAt ?? ""),
  };
}

export function positionJson(p: Position, cats: Category[]) {
  return { beschreibung: p.desc, details: p.detail ?? "", menge: p.qty ?? 1, einheit: p.unit ?? "psch", einzelpreis: p.ep ?? p.amt, gesamtpreis: p.amt, kategorie: cats.find((c) => c.id === p.categoryId)?.label ?? "" };
}

const DEFAULT_INTRO =
  "vielen Dank für Ihre Anfrage und Ihr Vertrauen.\n\nAnbei erhalten Sie unser unverbindliches Festpreisangebot für die im Folgenden beschriebenen Leistungen. Der genannte Preis ist ein verbindlicher Festpreis und wird nicht überschritten – es entstehen keine versteckten Zusatzkosten.\n\nWir freuen uns auf Ihre Rückmeldung und stehen Ihnen für Rückfragen jederzeit gerne zur Verfügung.";

export type CreateInput = {
  titel: string; empfaenger: string; anrede?: string; objektAdresse?: string; termin?: string; gueltigBis?: string;
  sachbearbeiter?: string; kundentyp?: string; anschreiben?: string; zahlungsbedingungen?: string; mengenberechnung?: boolean; positionen: unknown;
};

export function newDraft(a: CreateInput, offerId: string, positions: Position[], brutto: number): Draft {
  const fields: Record<string, unknown> = {
    "meta-offer-id": offerId, "meta-event": a.titel, "meta-recipient": a.empfaenger,
    "meta-location": a.objektAdresse ?? "", "meta-date": a.termin ?? "", "meta-valid-until": a.gueltigBis ?? "",
    "meta-clerk": a.sachbearbeiter ?? "", "meta-kundentyp": a.kundentyp === "gewerblich" ? "geschaeftlich" : "privat",
    "inp-greeting": a.anrede || autoGreeting(String(a.empfaenger ?? "")) || "Sehr geehrte Damen und Herren,", "inp-intro": a.anschreiben ?? DEFAULT_INTRO,
    "opt-mengen": a.mengenberechnung ?? true, "opt-signature": true, "opt-show-etage": false, "opt-show-termin": !!a.termin,
    "svc-entr-enabled": false, "svc-maler-enabled": false, "svc-boden-enabled": false, "svc-trocken-enabled": false, "svc-abriss-enabled": false,
    "log-km": "0", "log-etage": "0", "log-aufzug": "yes", "log-tragweg": "0", "log-halteverbot": false,
    "kon-psa": "0", "kon-eilfall": false, "kon-wochenende": false, "kon-wertanrechnung": "0",
  };
  if (a.zahlungsbedingungen) fields["inp-zahlung"] = a.zahlungsbedingungen;
  return {
    type: "entr", offerId, event: a.titel, recipient: a.empfaenger, location: a.objektAdresse ?? "",
    date: a.termin ?? "", validUntil: a.gueltigBis ?? "", clerk: a.sachbearbeiter ?? "",
    fields, positions, totalBrutto: brutto, savedAt: savedAtNow(), done: false,
  } as Draft;
}
