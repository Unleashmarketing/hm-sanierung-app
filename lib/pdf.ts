import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import type { Draft, Settings } from "./types";
import { allCategories } from "./types";

/* Holt Dateien wie das Logo aus den eigenen statischen Dateien des Hubs (env.ASSETS). */
type AssetFetcher = (path: string) => Promise<Response>;
let assetFetcher: AssetFetcher | null = null;
export function setAssetFetcher(fn: AssetFetcher) { assetFetcher = fn; }

/* ---------- Document model (built by public/angebot.html → buildPrintDoc, or from a draft) ---------- */
export type DocLine = { pos: string; title: string; desc?: string; qty?: number; unit?: string; ep?: number; amt: number; kind?: string };
export type PrintDoc = {
  title: string; recipient: string; meta: [string, string][]; greeting: string; intro: string;
  objCells: [string, string][]; mengen: boolean;
  blocks: { letter: string; label: string; subtotal: number; meta?: string; lines: DocLine[] }[];
  extras: DocLine[];
  packages?: { name: string; price: number; features: string[]; recommended: boolean }[];
  nettoBefore: number; rabatt: number; rabattLabel: string; mwstLabel: string; mwst: number;
  netto: number; brutto: number; gewerblich: boolean; totalLabel?: string;
  included: string[]; zahlung: string; signature: boolean;
};
export type Company = Record<string, unknown>;

// Helvetica (WinAnsi) only covers Latin-1 plus a few symbols.
const EXTRA = "€–—•„“”‚‘’…";
const clean = (s: unknown) =>
  String(s ?? "").replace(/\r/g, "").replace(/−/g, "-").replace(/[^\n\x20-\x7E\xA0-\xFF]/g, (c) => (EXTRA.includes(c) ? c : "?"));
// Same rule as public/greeting.js: salutation names the contact person from the recipient block.
export const autoGreeting = (text: string) => {
  for (const raw of text.split("\n")) {
    const l = raw.replace(/^\s*(z\.\s*H(d|än)?\.?|zu Händen|c\/o)\s*/i, "").trim();
    const m = l.match(/^(Herrn?|Frau)\s+(.+)$/i);
    if (!m) continue;
    const parts = m[2].trim().split(/\s+/);
    const name = [...parts.filter((p) => /^(Dr|Prof|Dipl|Ing)\.?/i.test(p) && p.endsWith(".")), parts[parts.length - 1]].join(" ");
    return /^frau$/i.test(m[1]) ? `Sehr geehrte Frau ${name},` : `Sehr geehrter Herr ${name},`;
  }
  return "";
};
const num = (n: unknown) => (typeof n === "number" && isFinite(n) ? n : Number(n) || 0);
const eur = (n: unknown) => num(n).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const qtyFmt = (n: unknown) => num(n).toLocaleString("de-DE", { maximumFractionDigits: 2 });
const date = (v: unknown) => (v ? String(v).split("-").reverse().join(".") : "–");
const savedDate = (v: unknown) => {
  const t = String(v ?? "");
  const de = t.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  if (de) return `${de[1].padStart(2, "0")}.${de[2].padStart(2, "0")}.${de[3].length === 2 ? "20" + de[3] : de[3]}`;
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : date(new Date().toISOString().slice(0, 10));
};
const ETAGE: Record<string, string> = { "0": "Erdgeschoss", "1": "1. Obergeschoss", "2": "2. Obergeschoss", "3": "3. Obergeschoss", "4": "4. OG oder höher" };

/* Mirrors SVC_INCLUSIONS / COMMON_INCLUSIONS in public/angebot.html (fallback for offers without printDoc). */
const SVC_INCLUSIONS: Record<string, string[]> = {
  entr: ["Vollständiges Ausräumen aller vereinbarten Räume", "Sortenreine, fachgerechte Entsorgung", "Komplettes Räumteam inkl. Container", "Entsorgungsnachweise auf Wunsch"],
  maler: ["Abdecken von Möbeln, Böden und Schutzbereichen", "Vorbereitung der Flächen (säubern, ggf. abkleben)", "Material – Standardfarbe (Weiß) inklusive", "Werkzeug, Aufräumen und Entsorgung Verpackung"],
  boden: ["Vorbereitung und Reinigung des Untergrunds", "Verlegung inkl. Verschnitt", "Fachgerechte Entsorgung des Altmaterials", "Endkehren der bearbeiteten Fläche"],
  trocken: ["Materialanlieferung und Aufbau", "Dämmung und Verfugung", "Erstes Schleifen der Fugen", "Bauschutt-Entsorgung"],
  abriss: ["Demontage gemäß Auftragsumfang", "Sortenreine Bauschutt-Trennung", "Vollständige Entsorgung über Container", "Entsorgungsnachweise auf Wunsch"],
};
const COMMON_INCLUSIONS = ["Besenreine Übergabe der Arbeitsflächen", "Vollumfänglicher Versicherungsschutz", "Schriftlicher Festpreis – keine Nachforderungen"];

/** Builds the document from a stored draft; uses the app's own printDoc when present. */
export function draftToDoc(d: Draft, s: Settings): PrintDoc {
  const fields = (d.fields ?? {}) as Record<string, unknown>;
  const f = (k: string) => (fields[k] == null ? "" : String(fields[k]));
  const on = (k: string, def: boolean) => (fields[k] == null ? def : fields[k] === true || fields[k] === "true");
  const stored = d["printDoc"] as PrintDoc | null | undefined;
  if (stored && Array.isArray(stored.blocks) && d.type !== "bad") {
    return { ...stored, meta: stored.meta.map(([k, v]) => [k, k === "Datum" ? savedDate(d.savedAt) : v] as [string, string]) };
  }
  const isBad = d.type === "bad";
  const mwstPct = s.prices.kon_mwst_pct ?? 19;
  const brutto = num(d.totalBrutto);
  const netto = brutto / (1 + mwstPct / 100);
  const rWert = num(fields["kon-rabatt-wert"]);
  const rabatt = isBad || rWert <= 0 ? 0 : f("kon-rabatt-art") === "eur" ? rWert : rWert < 100 ? netto / (1 - rWert / 100) - netto : 0;
  const cats = allCategories(s);
  const blocks: PrintDoc["blocks"] = [];
  for (const p of d.positions ?? []) {
    let b = blocks[blocks.length - 1];
    const label = cats.find((x) => x.id === p.categoryId)?.label ?? "Weitere Leistungen";
    if (!b || b.label !== label) { b = { letter: String.fromCharCode(65 + blocks.length), label, subtotal: 0, lines: [] }; blocks.push(b); }
    b.subtotal += num(p.amt);
    b.lines.push({ pos: b.letter + (b.lines.length + 1), title: p.desc, desc: p.detail, qty: p.qty ?? 1, unit: p.unit || "psch", ep: p.ep ?? p.amt, amt: num(p.amt) });
  }
  const active = Object.keys(SVC_INCLUSIONS).filter((k) => on(`svc-${k}-enabled`, false));
  const included = isBad || !active.length ? [] : [...new Set([...active.flatMap((k) => SVC_INCLUSIONS[k]), ...COMMON_INCLUSIONS])];
  const objCells: [string, string][] = [["Objekt-Adresse", String(d.location || f("meta-location") || "–")]];
  if (on("opt-show-etage", true)) objCells.push(["Etage", ETAGE[f("log-etage") || "0"] ?? f("bad-etage") ?? "Erdgeschoss"]);
  if (on("opt-show-termin", true)) objCells.push([isBad ? "Bauzeit" : "Termin", f("meta-date") ? date(f("meta-date")) : "nach Vereinbarung"]);
  const packages = isBad
    ? ["basic", "comfort", "premium"].map((l) => ({
        name: f(`pkg-${l}-name`) || l, price: num(fields[`pkg-${l}-price`]),
        features: f(`pkg-${l}-features`).split("\n").map((x) => x.trim()).filter(Boolean),
        recommended: f("pkg-recommended") === l,
      }))
    : undefined;
  return {
    title: String(d.event || f("meta-event") || "Festpreisangebot"),
    recipient: String(d.recipient ?? f("meta-recipient")),
    meta: [
      ["Angebot Nr.", String(d.offerId ?? f("meta-offer-id")) || "–"], ["Datum", savedDate(d.savedAt)],
      ["Wunschtermin", date(f("meta-date"))], [isBad ? "Gültig bis" : "Reserviert bis", date(f("meta-valid-until"))],
      ["Sachbearbeiter", f("meta-clerk") || "–"],
    ],
    greeting: (f("inp-greeting") && f("inp-greeting") !== "Sehr geehrte Damen und Herren," ? f("inp-greeting") : "") || autoGreeting(String(d.recipient ?? f("meta-recipient"))) || "Sehr geehrte Damen und Herren,", intro: f("inp-intro"),
    objCells, mengen: on("opt-mengen", false), blocks, extras: [], packages,
    nettoBefore: netto + rabatt, rabatt,
    rabattLabel: (f("kon-rabatt-titel") || "Rabatt") + (f("kon-rabatt-art") === "eur" ? "" : ` (${String(rWert).replace(".", ",")} %)`),
    mwstLabel: `zzgl. ${mwstPct} % MwSt.`, mwst: brutto - netto, netto, brutto,
    gewerblich: ["gewerblich", "geschaeftlich"].includes(f("meta-kundentyp")),
    totalLabel: isBad ? "Empfohlenes Paket" : undefined,
    included, zahlung: f("inp-zahlung"), signature: on("opt-signature", false),
  };
}

export async function renderOfferPdf(d: Draft, s: Settings): Promise<Uint8Array> {
  return renderDocPdf(draftToDoc(d, s), s.company);
}

/* ---------- Renderer ---------- */
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex("#1C2B36"), BROWN = hex("#A8834A"), GREY = hex("#56636A"), LINE = hex("#CFD5DB"), SOFT = hex("#E5E0D5"),
  BEIGE = hex("#FAFBFC"), MUTED = hex("#8C979E"), GOLD = hex("#D9BE93"), GREEN = hex("#2F6B4F"), RUST = hex("#8A6A36"), WHITE = rgb(1, 1, 1);
const mm = (v: number) => v * 2.8346;

async function loadLogo(pdf: PDFDocument, logo: unknown): Promise<PDFImage | null> {
  try {
    const src = String(logo || "HM Logo.png");
    let bytes: Uint8Array;
    if (src.startsWith("data:")) {
      bytes = Uint8Array.from(atob(src.split(",")[1] ?? ""), (ch) => ch.charCodeAt(0));
    } else {
      if (/^https?:/.test(src) || !assetFetcher) return null;
      const res = await assetFetcher("/" + encodeURI(src));
      if (!res.ok) return null;
      bytes = new Uint8Array(await res.arrayBuffer());
    }
    return bytes[0] === 0x89 && bytes[1] === 0x50 ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  } catch {
    return null;
  }
}

type Item = { h: number; draw: (y: number) => void; keepNext?: boolean; isLine?: boolean; tableHead?: () => Item };

export async function renderDocPdf(doc: PrintDoc, company: Company): Promise<Uint8Array> {
  const c = Object.fromEntries(Object.entries(company ?? {}).map(([k, v]) => [k, String(v ?? "")]));
  const W = 595.28, H = 841.89, ML = mm(20), R = W - mm(20), CW = R - ML;
  const TOP = H - mm(15), BOTTOM = mm(30);

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);
  const logo = await loadLogo(pdf, c.logo);
  let page!: PDFPage;
  const wrap = (text: string, f: PDFFont, size: number, width: number) => {
    const out: string[] = [];
    for (const para of clean(text).split("\n")) {
      let line = "";
      for (const w of para.split(" ")) {
        const t = line ? line + " " + w : w;
        if (TW(t, f, size) > width && line) { out.push(line); line = w; } else line = t;
      }
      out.push(line);
    }
    return out;
  };
  // ² and ³ are drawn as raised small digits: many PDF viewers drop them from the standard Helvetica font.
  const SUP: Record<string, string> = { "²": "2", "³": "3" };
  const segs = (t: string) => clean(t).split(/([²³])/).filter(Boolean);
  const TW = (t: string, f: PDFFont, size: number) =>
    segs(t).reduce((w, s) => w + (SUP[s] ? f.widthOfTextAtSize(SUP[s], size * 0.65) : f.widthOfTextAtSize(s, size)), 0);
  const T = (t: string, x: number, y: number, size: number, f: PDFFont, color: RGB = INK) => {
    let cx = x;
    for (const s of segs(t)) {
      if (SUP[s]) { page.drawText(SUP[s], { x: cx, y: y + size * 0.38, size: size * 0.65, font: f, color }); cx += f.widthOfTextAtSize(SUP[s], size * 0.65); }
      else { page.drawText(s, { x: cx, y, size, font: f, color }); cx += f.widthOfTextAtSize(s, size); }
    }
  };
  const TR = (t: string, xr: number, y: number, size: number, f: PDFFont, color: RGB = INK) =>
    T(t, xr - TW(t, f, size), y, size, f, color);
  const L = (x1: number, x2: number, y: number, color: RGB = LINE, th = 0.5) =>
    page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: th, color });
  const textItem = (t: string, size: number, f: PDFFont, color: RGB, lh: number, after = 0, keepNext = false): Item[] =>
    wrap(t, f, size, CW).map((l, i, a) => ({ h: size * lh + (i === a.length - 1 ? after : 0), keepNext: keepNext || i < a.length - 1,
      draw: (y) => T(l, ML, y - size, size, f, color) }));

  /* ----- build flow items ----- */
  const items: Item[] = [];
  items.push(...textItem(doc.title || "Festpreisangebot", 17, bold, INK, 1.25, 8, true));
  if (doc.greeting) items.push(...textItem(doc.greeting, 10, bold, INK, 1.45, 3, true));
  if (doc.intro) items.push(...textItem(doc.intro, 9.5, font, INK, 1.45, 8));

  if (doc.objCells?.length) {
    const cells = doc.objCells;
    items.push({ h: mm(13) + 12, draw: (y) => {
      const h = mm(13), cw = CW / cells.length;
      page.drawRectangle({ x: ML, y: y - h, width: CW, height: h, color: BEIGE, borderColor: LINE, borderWidth: 0.5 });
      cells.forEach(([l, v], i) => {
        T(clean(l).toUpperCase(), ML + 8 + i * cw, y - 13, 6.5, mono, GREY);
        T(wrap(v, bold, 9, cw - 14)[0] ?? "", ML + 8 + i * cw, y - 27, 9, bold);
      });
    } });
  }

  const xQ = R - mm(58), xE = R - mm(28), xT = ML + mm(11);
  const textW = (doc.mengen ? xQ - mm(20) : R - mm(30)) - xT;
  const tableHead = (): Item => ({ h: 18, keepNext: true, draw: (y) => {
    T("Pos.", ML, y - 9, 7, mono, GREY); T("Leistung", xT, y - 9, 7, mono, GREY);
    if (doc.mengen) { TR("Menge", xQ, y - 9, 7, mono, GREY); TR("EP", xE, y - 9, 7, mono, GREY); }
    TR("Gesamt", R, y - 9, 7, mono, GREY); L(ML, R, y - 13, INK, 0.8);
  } });
  const lineItem = (l: DocLine, color: RGB = INK): Item => {
    const title = wrap(l.title, bold, 9, textW), desc = l.desc ? wrap(l.desc, font, 8, textW) : [];
    const h = 6 + title.length * 11.5 + desc.length * 10.5 + 7;
    return { h, isLine: true, tableHead, draw: (y) => {
      let yy = y - 6 - 9;
      if (l.pos) T(l.pos, ML, yy, 8, mono, GREY);
      if (doc.mengen && l.kind !== "discount" && l.qty != null) {
        TR(`${qtyFmt(l.qty)} ${l.unit ?? ""}`.trim(), xQ, yy, 8.5, font, color); TR(eur(l.ep ?? l.amt), xE, yy, 8.5, font, color);
      }
      TR((l.amt < 0 ? "- " : "") + eur(Math.abs(l.amt)), R, yy, 9, bold, color);
      for (const t of title) { T(t, xT, yy, 9, bold, color); yy -= 11.5; }
      for (const t of desc) { T(t, xT, yy + 1, 8, font, GREY); yy -= 10.5; }
      L(ML, R, y - h + 1, SOFT, 0.4);
    } };
  };

  if (doc.packages?.length) {
    for (const p of doc.packages) {
      const half = Math.ceil(p.features.length / 2), fx = ML + mm(52), fw = (R - 10 - fx) / 2;
      const h = Math.max(mm(18), 16 + half * 12.5);
      items.push({ h: h + 6, isLine: true, draw: (y) => {
        page.drawRectangle({ x: ML, y: y - h, width: CW, height: h, color: p.recommended ? BEIGE : undefined, borderColor: p.recommended ? BROWN : LINE, borderWidth: p.recommended ? 1.2 : 0.6 });
        T(p.name, ML + 10, y - 18, 12, bold);
        if (p.recommended) T("EMPFOHLEN", ML + 10, y - 30, 6.5, mono, BROWN);
        if (p.price > 0) T(eur(p.price), ML + 10, y - h + 10, 13, bold, BROWN);
        p.features.forEach((ft, i) => {
          const col = i < half ? 0 : 1, row = i < half ? i : i - half;
          T("• " + (wrap(ft, font, 8.5, fw - 10)[0] ?? ""), fx + col * fw, y - 16 - row * 12.5, 8.5, font);
        });
      } });
    }
  }

  for (const b of doc.blocks ?? []) {
    items.push({ h: 22, keepNext: true, draw: (y) => {
      T(`${doc.mengen ? `Block ${b.letter} · ` : ""}${b.label}`.toUpperCase(), ML, y - 14, 9, bold, BROWN);
      TR(`Zwischensumme ${eur(b.subtotal)}`, R, y - 14, 7.5, font, GREY);
    } });
    items.push(tableHead());
    for (const l of b.lines) items.push(lineItem(l));
    items.push({ h: 8, draw: () => {} });
  }
  if (doc.extras?.length) {
    items.push({ h: 22, keepNext: true, draw: (y) => T("LOGISTIK & KONDITIONEN", ML, y - 14, 9, bold, BROWN) });
    items.push(tableHead());
    for (const l of doc.extras) items.push(lineItem(l, l.kind === "discount" ? GREEN : RUST));
    items.push({ h: 8, draw: () => {} });
  }

  // Closing: price table + total box stay together.
  const tx = R - mm(82);
  const rows: [string, string, PDFFont, RGB][] = [];
  if (!doc.packages?.length) {
    rows.push(["Zwischensumme netto", eur(doc.nettoBefore), font, INK]);
    if (doc.rabatt > 0) rows.push([doc.rabattLabel, "- " + eur(doc.rabatt), font, GREEN]);
    rows.push([doc.mwstLabel, eur(doc.mwst), font, INK]);
    rows.push(["Gesamtbetrag brutto", eur(doc.brutto), bold, INK]);
  }
  const boxH = mm(19);
  items.push({ h: rows.length * 15 + (rows.length ? 10 : 0) + boxH + 12, draw: (y) => {
    let yy = y - 11;
    rows.forEach(([l, v, f, col], i) => {
      if (i === rows.length - 1) { L(tx, R, yy + 10, INK, 0.8); yy -= 3; }
      T(l, tx, yy, 9.5, f, col); TR(v, R, yy, 9.5, f, col); yy -= 15;
    });
    const top = rows.length ? yy - 2 : y;
    page.drawRectangle({ x: ML, y: top - boxH, width: CW, height: boxH, color: INK });
    page.drawRectangle({ x: ML, y: top - 2, width: CW, height: 2, color: BROWN });
    T("FESTPREIS GARANTIERT", ML + 14, top - 19, 7, bold, GOLD);
    const label = doc.totalLabel ?? (doc.gewerblich ? "Gesamtbetrag netto" : "Gesamtbetrag brutto");
    T(label.toUpperCase(), ML + 14, top - 33, 8, mono, MUTED);
    const big = eur(doc.gewerblich ? doc.netto : doc.brutto), small = doc.gewerblich ? "netto, zzgl. MwSt." : "brutto";
    const sw = font.widthOfTextAtSize(small, 9);
    T(small, R - 14 - sw, top - 32, 9, font, MUTED);
    TR(big, R - 14 - sw - 8, top - 34, 20, bold, WHITE);
  } });

  if (doc.included?.length) {
    const its = doc.included, half = Math.ceil(its.length / 2), colW = (CW - 24) / 2, h = 28 + half * 12.5;
    items.push({ h: h + 10, draw: (y) => {
      page.drawRectangle({ x: ML, y: y - h, width: CW, height: h, color: BEIGE });
      page.drawRectangle({ x: ML, y: y - h, width: 2, height: h, color: BROWN });
      T("Im Festpreis enthalten", ML + 12, y - 16, 10, bold);
      its.forEach((it, i) => {
        const col = i < half ? 0 : 1, r = i < half ? i : i - half, yy = y - 31 - r * 12.5;
        T("+", ML + 12 + col * colW, yy, 8.5, bold, GREEN);
        T(wrap(it, font, 8.5, colW - 14)[0] ?? "", ML + 22 + col * colW, yy, 8.5, font);
      });
    } });
  }
  if (doc.zahlung) items.push(...textItem(doc.zahlung, 8.5, font, GREY, 1.45, 4));
  if (doc.signature) {
    items.push({ h: mm(32), draw: (y) => {
      const sw = (CW - mm(16)) / 2, ly = y - mm(22);
      L(ML, ML + sw, ly, INK, 0.8); L(ML + sw + mm(16), R, ly, INK, 0.8);
      T("Ort, Datum", ML, ly - 10, 8, font, GREY); T("Unterschrift Auftraggeber", ML + sw + mm(16), ly - 10, 8, font, GREY);
    } });
  }

  /* ----- paginate: keep-with-next, repeat table heads, never leave the closing alone on a page ----- */
  const recLines = Math.min(6, clean(doc.recipient).split("\n").length);
  const headerBottom = Math.min(H - mm(40) - 16 - recLines * 13.5, H - mm(40) - (doc.meta?.length ?? 0) * 13) - 22;
  const paginate = (forceBreakAt: number) => {
    const pages: { idx: number; head?: boolean }[][] = [[]];
    let y = headerBottom, curHead: (() => Item) | undefined;
    const heightFrom = (i: number) => { let h = items[i].h, j = i; while (items[j]?.keepNext && items[j + 1]) h += items[++j].h; return h; };
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.tableHead) curHead = it.tableHead; else if (!it.isLine && !it.keepNext && it.h > 10) curHead = undefined;
      const need = Math.min(heightFrom(i), TOP - BOTTOM - 40);
      if ((y - need < BOTTOM || i === forceBreakAt) && pages[pages.length - 1].length) {
        pages.push([]); y = TOP;
        if (it.isLine && it.tableHead) { pages[pages.length - 1].push({ idx: -1, head: true }); y -= 18; }
      }
      pages[pages.length - 1].push({ idx: i }); y -= it.h;
    }
    return pages;
  };
  const lastLine = items.reduce((a, it, i) => (it.isLine ? i : a), -1);
  let pages = paginate(-1);
  const last = pages[pages.length - 1];
  if (pages.length > 1 && lastLine >= 0 && last.every((p) => p.idx > lastLine)) {
    // Pull the last two rows (or one) over so the closing never stands alone.
    for (const k of [lastLine - 1, lastLine]) {
      if (k < 0 || !items[k].isLine) continue;
      let b = k;
      while (b > 0 && items[b - 1].keepNext) b--;
      const tryPages = paginate(b);
      if (tryPages.length === pages.length) { pages = tryPages; break; }
    }
  }

  /* ----- draw ----- */
  const drawHeader = () => {
    if (logo) { const sz = mm(24); page.drawImage(logo, { x: R - sz, y: H - mm(12) - sz, width: sz, height: sz }); }
    let y = H - mm(40);
    T([c.name, c.strasse, c.plzOrt].filter(Boolean).join(" · "), ML, y, 6.5, mono, GREY);
    L(ML, ML + mm(85), y - 3); y -= 16;
    for (const l of clean(doc.recipient).split("\n").slice(0, 6)) { T(l, ML, y, 10, font); y -= 13.5; }
    let my = H - mm(40);
    for (const [k, v] of doc.meta ?? []) {
      T(k, R - mm(68), my, 8.5, font, GREY); TR(v, R, my, 8.5, bold); my -= 13;
    }
  };
  pages.forEach((pg, pi) => {
    page = pdf.addPage([W, H]);
    let y = TOP;
    if (pi === 0) { drawHeader(); y = headerBottom; }
    for (const { idx, head } of pg) {
      const it = head ? tableHead() : items[idx];
      it.draw(y); y -= it.h;
    }
  });

  const cols: [string, string[]][] = [
    [c.name || "HeinzelMänner GmbH", ["Hausmeister Dienste und", "Gebäude Service", c.strasse ?? "", c.plzOrt ?? ""]],
    ["Kontakt", [`Tel.: ${c.tel ?? ""}`, `Mobil: ${c.mobil ?? ""}`, c.email ?? ""]],
    ["Geschäftsführer", [c.geschaeftsfuehrer ?? "", "USt-IdNr.", c.ustid ?? ""]],
  ];
  const all = pdf.getPages();
  all.forEach((pg, i) => {
    page = pg;
    const top = mm(25);
    L(ML, R, top, hex("#E1E5EA"));
    cols.forEach(([h, ls], ci) => {
      let fy = top - 10;
      T(h, ML + ci * (CW / 3), fy, 7, bold);
      for (const l of ls) { fy -= 9; T(l, ML + ci * (CW / 3), fy, 7, font, GREY); }
    });
    TR(`Seite ${i + 1} / ${all.length}`, R, mm(6), 6.5, font, GREY);
  });
  return pdf.save();
}
