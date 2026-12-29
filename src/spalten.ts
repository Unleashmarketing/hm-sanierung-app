import type { Env } from "../lib/auth";

/* Spalten des Projekte-Boards. Umbenennen, neu anlegen, verschieben und Farbe ändern geht direkt im Board.
   Der Schlüssel (key) einer Spalte ändert sich nie, auch nicht beim Umbenennen: daran hängen Ben, die KI und alte Projekte.
   Was eine Spalte für Beträge und Kundenstatus bedeutet, steht in "art":
     vor     = noch kein Auftrag (Anfrage, Besichtigung, Angebot)
     laufend = beauftragt (In Arbeit, Abrechnung)
     fertig  = abgeschlossen (Erledigt)
   Gespeichert als JSON in meta.board_spalten; fehlt der Eintrag, gelten die Standardspalten. */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string; uid: string } };

export type Art = "vor" | "laufend" | "fertig";
export type Spalte = { key: string; label: string; color: string; art: Art; fest?: boolean };

export const STANDARD: Spalte[] = [
  { key: "anfrage", label: "Anfrage", color: "#A8834A", art: "vor", fest: true },
  { key: "besichtigung", label: "Besichtigung", color: "#2F5F7A", art: "vor", fest: true },
  { key: "angebot", label: "Angebot", color: "#6B5B95", art: "vor", fest: true },
  { key: "arbeit", label: "In Arbeit", color: "#1C2B36", art: "laufend", fest: true },
  { key: "abrechnung", label: "Abrechnung", color: "#B3261E", art: "laufend", fest: true },
  { key: "erledigt", label: "Erledigt", color: "#2F6B4F", art: "fertig", fest: true },
];
const FEST = new Map(STANDARD.map((s) => [s.key, s]));
const ARTEN: Art[] = ["vor", "laufend", "fertig"];
const MAX_SPALTEN = 20;
const K = "board_spalten";

const label = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
const color = (v: unknown) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toUpperCase() : null);
const same = (a: string, b: string) => a.toLocaleLowerCase("de-DE") === b.toLocaleLowerCase("de-DE");

/* Gespeicherte Liste lesen; Standardspalten sind immer dabei, ihre Bedeutung ist fest. */
export function parseSpalten(raw: string | null | undefined): Spalte[] {
  let list: Partial<Spalte>[] = [];
  try { const j = JSON.parse(raw || "null") as { spalten?: Partial<Spalte>[] } | null; if (Array.isArray(j?.spalten)) list = j!.spalten!; } catch { /* Standard */ }
  const out: Spalte[] = [];
  for (const s of list) {
    if (!s?.key || out.some((x) => x.key === s.key)) continue;
    const f = FEST.get(s.key);
    out.push({ key: s.key, label: label(s.label) || f?.label || s.key, color: color(s.color) || f?.color || "#56636A", art: f?.art ?? (ARTEN.includes(s.art as Art) ? (s.art as Art) : "vor"), ...(f ? { fest: true } : {}) });
  }
  if (!out.length) return STANDARD.map((s) => ({ ...s }));
  for (const s of STANDARD) if (!out.some((x) => x.key === s.key)) out.push({ ...s });
  return out;
}

const readRaw = async (env: Env) => (await env.DB.prepare("SELECT v FROM meta WHERE k = ?1").bind(K).first<{ v: string }>())?.v ?? null;
export const loadSpalten = async (env: Env) => parseSpalten(await readRaw(env));

/* Spalte über Schlüssel oder (umbenannten) Namen finden */
export const findSpalte = (list: Spalte[], v: unknown) => {
  const x = String(v ?? "").trim();
  return list.find((s) => s.key === x) ?? list.find((s) => same(s.label, x));
};

class Fehler extends Error { status: number; constructor(msg: string, status = 400) { super(msg); this.status = status; } }

/* Lesen, ändern, speichern: hat inzwischen jemand anderes gespeichert, mit dem neuen Stand noch einmal. */
async function change(env: Env, fn: (list: Spalte[]) => { list: Spalte[]; extra?: D1PreparedStatement[] }) {
  for (let i = 0; i < 4; i++) {
    const raw = await readRaw(env);
    const { list, extra } = fn(parseSpalten(raw));
    const v = JSON.stringify({ at: Date.now() + "-" + Math.random().toString(36).slice(2, 6), spalten: list });
    const r = raw === null
      ? await env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES (?1, ?2)").bind(K, v).run()
      : await env.DB.prepare("UPDATE meta SET v = ?2 WHERE k = ?1 AND v = ?3").bind(K, v, raw).run();
    if (r.meta.changes) { if (extra?.length) await env.DB.batch(extra); return list; }
  }
  throw new Fehler("Jemand anderes ändert gerade die Spalten. Bitte noch einmal versuchen.", 409);
}

const run = async (fn: () => Promise<Response>) => {
  try { return await fn(); } catch (e) { if (e instanceof Fehler) return Response.json({ error: e.message }, { status: e.status }); throw e; }
};
const body = async (request: Request) => {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") throw new Fehler("Ungültig");
  return b;
};
const checkLabel = (list: Spalte[], v: unknown, key = "") => {
  const l = label(v);
  if (!l) throw new Fehler("Bitte einen Namen für die Spalte eingeben.");
  if (list.some((s) => s.key !== key && same(s.label, l))) throw new Fehler(`Es gibt schon eine Spalte „${l}“.`, 409);
  return l;
};
/* Position: vor = Schlüssel der Spalte rechts davon, leer = ganz ans Ende */
const place = (list: Spalte[], s: Spalte, vor: unknown) => {
  const rest = list.filter((x) => x.key !== s.key), i = vor ? rest.findIndex((x) => x.key === String(vor)) : -1;
  rest.splice(i < 0 ? rest.length : i, 0, s);
  return rest;
};

export const onList = async ({ env }: Ctx) => Response.json({ spalten: await loadSpalten(env) });

/* { label, color?, art?, vor? } */
export const onCreate = ({ request, env }: Ctx) => run(async () => {
  const b = await body(request);
  const key = "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const spalten = await change(env, (list) => {
    if (list.length >= MAX_SPALTEN) throw new Fehler(`Mehr als ${MAX_SPALTEN} Spalten gehen nicht.`);
    const s: Spalte = { key, label: checkLabel(list, b.label), color: color(b.color) || "#56636A", art: ARTEN.includes(b.art as Art) ? (b.art as Art) : "vor" };
    return { list: place(list, s, b.vor) };
  });
  return Response.json({ ok: true, key, spalten });
});

/* { label?, color?, art?, vor? } – vor: null schiebt ganz nach rechts */
export const onUpdate = ({ request, env, params }: Ctx) => run(async () => {
  const b = await body(request);
  const spalten = await change(env, (list) => {
    const s = list.find((x) => x.key === params.key);
    if (!s) throw new Fehler("Spalte nicht gefunden", 404);
    if ("label" in b) s.label = checkLabel(list, b.label, s.key);
    if ("color" in b) s.color = color(b.color) || s.color;
    if ("art" in b && !s.fest && ARTEN.includes(b.art as Art)) s.art = b.art as Art;
    return { list: "vor" in b && b.vor !== s.key ? place(list, s, b.vor) : list };
  });
  return Response.json({ ok: true, spalten });
});

/* Eigene Spalte löschen; ihre Projekte wandern in die Spalte ?nach=<key> (Pflicht, wenn welche drin liegen). */
export const onDelete = ({ request, env, params, data }: Ctx) => run(async () => {
  const nach = new URL(request.url).searchParams.get("nach") || "";
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM jobs WHERE deleted = 0 AND status = ?1").bind(params.key).first<{ n: number }>())?.n ?? 0;
  const spalten = await change(env, (list) => {
    const s = list.find((x) => x.key === params.key);
    if (!s) throw new Fehler("Spalte nicht gefunden", 404);
    if (s.fest) throw new Fehler("Diese Spalte gehört zum festen Ablauf und kann nur umbenannt werden.");
    const ziel = list.find((x) => x.key === nach && x.key !== s.key);
    if (n && !ziel) throw new Fehler(`In der Spalte liegen noch ${n} Projekte. Bitte eine Zielspalte wählen.`, 409);
    const to = ziel?.key ?? "anfrage";
    return {
      list: list.filter((x) => x.key !== s.key),
      extra: [env.DB.prepare("UPDATE jobs SET status = ?1, updated_at = datetime('now'), updated_by = ?2 WHERE status = ?3").bind(to, data.user, s.key)],
    };
  });
  return Response.json({ ok: true, spalten });
});
