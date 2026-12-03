/* Prüft die Anmeldung über Cloudflare Access.
   Access setzt bei jeder Anfrage den Header Cf-Access-Jwt-Assertion (ein signiertes JWT).
   Wir prüfen Signatur, Ablaufzeit, Aussteller und Zielgruppe (AUD) selbst, damit die API
   auch dann geschlossen bleibt, wenn Access einmal falsch eingestellt sein sollte. */

export type Env = {
  DB: D1Database;
  ASSETS: { fetch: (req: Request | string) => Promise<Response> };
  ACCESS_TEAM_DOMAIN?: string; // z. B. "hm-sanierung.cloudflareaccess.com"
  ACCESS_AUD?: string;         // "Application Audience (AUD) Tag" der Access-Anwendung
  DEV_NO_AUTH?: string;        // nur lokal: "1" schaltet die Prüfung ab
  ANTHROPIC_API_KEY?: string;
  KI_MODEL?: string;
};

type Jwk = JsonWebKey & { kid: string };
let certCache: { at: number; keys: Jwk[] } | null = null;

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

async function certs(team: string): Promise<Jwk[]> {
  if (certCache && Date.now() - certCache.at < 10 * 60_000) return certCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("Access-Zertifikate nicht abrufbar");
  const { keys } = (await res.json()) as { keys: Jwk[] };
  certCache = { at: Date.now(), keys };
  return keys;
}

export async function currentUser(request: Request, env: Env): Promise<string | null> {
  if (env.DEV_NO_AUTH === "1") return "lokal@test";
  const team = (env.ACCESS_TEAM_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  const aud = env.ACCESS_AUD || "";
  if (!team || !aud) return null; // nicht eingerichtet → alles gesperrt
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return null;
  const [h, p, sig] = token.split(".");
  if (!h || !p || !sig) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64url(h))) as { kid?: string; alg?: string };
    const payload = JSON.parse(new TextDecoder().decode(b64url(p))) as { aud?: string | string[]; exp?: number; iss?: string; email?: string };
    if (header.alg !== "RS256") return null;
    const key = (await certs(team)).find((k) => k.kid === header.kid);
    if (!key) return null;
    const cryptoKey = await crypto.subtle.importKey("jwk", key, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, b64url(sig), new TextEncoder().encode(`${h}.${p}`));
    if (!ok) return null;
    const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!auds.includes(aud)) return null;
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
    if (payload.iss !== `https://${team}`) return null;
    return payload.email || "unbekannt";
  } catch {
    return null;
  }
}
