import type { Env } from "../../lib/auth";
import { renderDocPdf, setAssetFetcher, type PrintDoc } from "../../lib/pdf";

/* Erzeugt das Angebots-PDF aus dem Dokument, das die Seite schickt (Layout wie im Druck). */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const text = await request.text();
  if (text.length > 500_000) return new Response("Zu groß", { status: 413 });
  let body: { doc?: PrintDoc; company?: Record<string, unknown> };
  try { body = JSON.parse(text); } catch { return new Response("Ungültig", { status: 400 }); }
  const doc = body.doc;
  if (!doc || !Array.isArray(doc.blocks) || !Array.isArray(doc.meta)) return new Response("Ungültig", { status: 400 });
  if (doc.blocks.reduce((n, b) => n + (b.lines?.length ?? 0), 0) > 400) return new Response("Zu viele Positionen", { status: 413 });
  const company = body.company ?? {};
  if (typeof company.logo === "string" && company.logo.startsWith("http")) company.logo = "HM Logo.png";
  const origin = new URL(request.url).origin;
  setAssetFetcher((path) => env.ASSETS.fetch(new Request(origin + path)));
  const bytes = await renderDocPdf(doc, company);
  const nr = String(doc.meta.find(([k]) => k === "Angebot Nr.")?.[1] ?? "Angebot").replace(/[^\w-]/g, "");
  return new Response(bytes as unknown as BodyInit, {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${nr}.pdf"`, "cache-control": "no-store" },
  });
};
