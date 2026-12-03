import type { Env } from "../lib/auth";
import { allCategories, type Draft } from "../lib/types";
import { buildPositions, calcTotals, findOffer, loadOffers, offerKey, loadSettings, newDraft, nextOfferId, positionJson, saveCategories, saveOffer, savedAtNow, summarize, validatePositions, type CreateInput } from "../lib/offers";
import { renderOfferPdf, setAssetFetcher } from "../lib/pdf";

/* Angebote per API: auflisten, ansehen, anlegen, ändern, erledigt setzen, PDF.
   Genutzt von Ben (Sekretariat) und vom Assistenten – die Rechner im Browser speichern weiter über /api/offers. */
type Ctx = { request: Request; env: Env; params: Record<string, string>; data: { user: string } };
const bad = (msg: string, status = 400) => Response.json({ error: msg }, { status });

export const onPrices = async ({ env }: Ctx) => {
  const s = await loadSettings(env);
  return Response.json({ preise_netto: s.prices, kategorien: allCategories(s).map((c) => c.label), firma: s.company });
};

export const onList = async ({ request, env }: Ctx) => {
  const u = new URL(request.url);
  const status = u.searchParams.get("status") || "alle", q = (u.searchParams.get("suche") || "").toLowerCase();
  let list = (await loadOffers(env)).map((r) => summarize(r.draft));
  if (status === "aktiv") list = list.filter((d) => !d.erledigt);
  if (status === "erledigt") list = list.filter((d) => d.erledigt);
  if (q) list = list.filter((d) => [d.angebotsnummer, d.titel, d.objekt, d.empfaenger].join(" ").toLowerCase().includes(q));
  return Response.json({ angebote: list });
};

export const onGet = async ({ env, params }: Ctx) => {
  const [rows, s] = await Promise.all([loadOffers(env), loadSettings(env)]);
  const r = findOffer(rows, decodeURIComponent(params.nr));
  if (!r) return bad("Angebot nicht gefunden", 404);
  const d = r.draft, f = (d.fields ?? {}) as Record<string, unknown>;
  return Response.json({
    ...summarize(d),
    anrede: String(f["inp-greeting"] ?? ""), anschreiben: String(f["inp-intro"] ?? ""), zahlungsbedingungen: String(f["inp-zahlung"] ?? ""),
    gueltigBis: String(f["meta-valid-until"] ?? ""), sachbearbeiter: String(d.clerk ?? f["meta-clerk"] ?? ""),
    positionen: (d.positions ?? []).map((p) => positionJson(p, allCategories(s))),
    link: `/${d.type === "bad" ? "bad" : "angebot"}.html?nr=${encodeURIComponent(String(d.offerId || ""))}`,
    hinweis: d.type === "bad" ? "Badsanierungs-Angebote mit Paketen bitte im Bad-Rechner bearbeiten." : "",
  });
};

export const onCreate = async ({ request, env, data }: Ctx) => {
  const a = (await request.json().catch(() => null)) as CreateInput | null;
  if (!a || !String(a.titel || "").trim() || !String(a.empfaenger || "").trim()) return bad("titel und empfaenger sind Pflicht");
  let input;
  try { input = validatePositions(a.positionen); } catch (e) { return bad((e as Error).message); }
  const [rows, s] = await Promise.all([loadOffers(env), loadSettings(env)]);
  const { positions, changed } = buildPositions(input, s);
  if (changed) await saveCategories(env, s, data.user);
  const totals = calcTotals(positions, s.prices);
  const offerId = await nextOfferId(env, rows);
  const draft = newDraft(a, offerId, positions, totals.brutto);
  await saveOffer(env, draft, data.user);
  return Response.json({ ok: true, angebotsnummer: offerId, key: offerKey(draft), ...totals, link: `/angebot.html?nr=${offerId}` });
};

export const onUpdate = async ({ request, env, params, data }: Ctx) => {
  const a = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!a) return bad("Ungültig");
  const [rows, s] = await Promise.all([loadOffers(env), loadSettings(env)]);
  const r = findOffer(rows, decodeURIComponent(params.nr));
  if (!r) return bad("Angebot nicht gefunden", 404);
  const d: Draft = { ...r.draft };
  if ("erledigt" in a) d.done = !!a.erledigt;
  const textKeys = ["titel", "empfaenger", "anrede", "objektAdresse", "gueltigBis", "anschreiben", "zahlungsbedingungen", "positionen"];
  if (textKeys.some((k) => k in a)) {
    if (d.type === "bad") return bad("Badsanierungs-Angebote mit Paketen können nur im Bad-Rechner geändert werden.");
    const f = { ...((d.fields ?? {}) as Record<string, unknown>) };
    const set = (field: string, key: string, v: unknown) => { if (v === undefined) return; f[field] = String(v); if (key) (d as Record<string, unknown>)[key] = String(v); };
    set("meta-event", "event", a.titel); set("meta-recipient", "recipient", a.empfaenger); set("inp-greeting", "", a.anrede);
    set("meta-location", "location", a.objektAdresse); set("meta-valid-until", "validUntil", a.gueltigBis);
    set("inp-intro", "", a.anschreiben); set("inp-zahlung", "", a.zahlungsbedingungen);
    if (a.positionen !== undefined) {
      let input;
      try { input = validatePositions(a.positionen); } catch (e) { return bad((e as Error).message); }
      const { positions, changed } = buildPositions(input, s);
      if (changed) await saveCategories(env, s, data.user);
      d.positions = positions;
      delete (d as Record<string, unknown>).printDoc; // Druckbild neu aufbauen
    }
    d.fields = f;
    d.totalBrutto = calcTotals(d.positions ?? [], s.prices).brutto;
    d.savedAt = savedAtNow();
  }
  await saveOffer(env, d, data.user);
  return Response.json({ ok: true, ...summarize(d) });
};

export const onPdf = async ({ request, env, params }: Ctx) => {
  const [rows, s] = await Promise.all([loadOffers(env), loadSettings(env)]);
  const r = findOffer(rows, decodeURIComponent(params.nr));
  if (!r) return bad("Angebot nicht gefunden", 404);
  const origin = new URL(request.url).origin;
  setAssetFetcher((path) => env.ASSETS.fetch(new Request(origin + path)));
  const bytes = await renderOfferPdf(r.draft, s);
  const nr = String(r.draft.offerId || "Angebot").replace(/[^\w-]/g, "");
  return new Response(bytes as unknown as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="Angebot_${nr}.pdf"`, "cache-control": "no-store" } });
};
