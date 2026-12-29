/* HM Hub · Anmeldung mit einem gemeinsamen Passwort.
   Nach dem Login bekommt der Browser ein signiertes Cookie, das lange gilt und sich bei
   Nutzung selbst verlängert ("einmal angemeldet, immer angemeldet").
   Wird das Passwort (Secret HUB_PASSWORD) geändert, sind alle Geräte abgemeldet. */

export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  HUB_PASSWORD?: string;   // gemeinsames Passwort (als Secret hinterlegen)
  DEV_NO_AUTH?: string;    // nur lokal: "1" schaltet die Anmeldung ab
  ANTHROPIC_API_KEY?: string;
  KI_MODEL?: string;
  KI_MODEL_FAST?: string;  // schnelleres Modell für den Dashboard-Assistenten
  FILES?: KVNamespace;     // Dokumentenablage für Aufträge (Cloudflare KV, max. 25 MB je Datei)
};

export const COOKIE = "hm_session";
const MAX_AGE = 400 * 24 * 3600;        // höchste Dauer, die Browser erlauben
const RENEW_AFTER = 7 * 24 * 3600;      // Cookie wird erneuert, wenn älter als 7 Tage
const MAX_ATTEMPTS = 10;                // Fehlversuche je IP …
const WINDOW_MIN = 15;                  // … in 15 Minuten

const enc = new TextEncoder();
const b64url = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

/* Zufälliger Schlüsselanteil, einmalig in der Datenbank erzeugt. Zusammen mit dem Passwort
   ergibt er den Signaturschlüssel: neues Passwort → alte Cookies ungültig. */
async function salt(env: Env): Promise<string> {
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k = 'session_salt'").first<{ v: string }>();
  if (row?.v) return row.v;
  const fresh = b64url(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('session_salt', ?1)").bind(fresh).run();
  const again = await env.DB.prepare("SELECT v FROM meta WHERE k = 'session_salt'").first<{ v: string }>();
  return again?.v ?? fresh;
}

async function hmacKey(env: Env) {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode((await salt(env)) + "\u0000" + (env.HUB_PASSWORD ?? "")));
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export type Session = { name: string; uid: string; iat: number };

/* Konto-Schlüssel aus dem Namen: Groß-/Kleinschreibung und doppelte Leerzeichen egal. */
export const normUid = (name: string) => String(name || "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE").slice(0, 60);
const prettyName = (name: string) => {
  const n = String(name || "").normalize("NFC").trim().replace(/\s+/g, " ").slice(0, 60);
  return n === n.toLocaleLowerCase("de-DE") || n === n.toLocaleUpperCase("de-DE")
    ? n.toLocaleLowerCase("de-DE").replace(/(^|[\s-])(\p{L})/gu, (_m, a, b) => a + b.toLocaleUpperCase("de-DE"))
    : n;
};
export const RESERVED = new Set(["ben"]);

/* Finanzen (alle Rechnungen) sehen nur Jonas und Sascha, dazu Ben (Sekretariat) und der lokale Entwicklungsmodus. */
const SEES_FINANCE = new Set(["jonas", "jonas hanauer", "sascha", "sascha heck", "ben", "lokal"]);
export const seesFinance = (uid: string) => SEES_FINANCE.has(uid);

/* Konto zum Namen holen oder anlegen. Liefert den gespeicherten Anzeigenamen. */
export async function ensureUser(env: Env, name: string): Promise<{ uid: string; name: string }> {
  const uid = normUid(name);
  await env.DB.prepare("INSERT INTO users (uid, name, last_seen) VALUES (?1, ?2, datetime('now')) ON CONFLICT(uid) DO UPDATE SET last_seen = datetime('now')")
    .bind(uid, prettyName(name)).run();
  const row = await env.DB.prepare("SELECT name FROM users WHERE uid = ?1").bind(uid).first<{ name: string }>();
  return { uid, name: row?.name ?? prettyName(name) };
}

export async function makeCookie(env: Env, name: string): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify({ n: name, iat: Math.floor(Date.now() / 1000) })));
  const sig = b64url(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(payload)));
  return `${COOKIE}=${payload}.${sig}; Max-Age=${MAX_AGE}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

export const clearCookie = () => `${COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`;

export async function readSession(request: Request, env: Env): Promise<Session | null> {
  if (env.DEV_NO_AUTH === "1") return { name: "Lokal", uid: "lokal", iat: Math.floor(Date.now() / 1000) };
  if (!env.HUB_PASSWORD) return null; // nicht eingerichtet → alles gesperrt
  const cookie = request.headers.get("Cookie") || "";
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return null;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(env), fromB64url(sig), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { n?: string; iat?: number };
    if (!data.iat || data.iat * 1000 + MAX_AGE * 1000 < Date.now()) return null;
    const name = String(data.n || "Mitarbeiter").slice(0, 60);
    return { name, uid: normUid(name), iat: data.iat };
  } catch {
    return null;
  }
}

export const needsRenewal = (s: Session) => Date.now() / 1000 - s.iat > RENEW_AFTER;

/* Vergleich in konstanter Zeit, damit die Antwortzeit nichts über das Passwort verrät. */
async function samePassword(a: string, b: string) {
  const [ha, hb] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function login(request: Request, env: Env): Promise<Response> {
  if (!env.HUB_PASSWORD) return Response.json({ error: "Der Login ist noch nicht eingerichtet (HUB_PASSWORD fehlt)." }, { status: 503 });
  const ip = request.headers.get("CF-Connecting-IP") || "unbekannt";
  const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString();
  const tries = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?1 AND at > ?2").bind(ip, since).first<{ n: number }>();
  if ((tries?.n ?? 0) >= MAX_ATTEMPTS) {
    return Response.json({ error: `Zu viele Fehlversuche. Bitte in ${WINDOW_MIN} Minuten erneut versuchen.` }, { status: 429 });
  }
  const body = (await request.json().catch(() => ({}))) as { name?: unknown; password?: unknown };
  const name = String(body.name ?? "").trim().slice(0, 60);
  const password = String(body.password ?? "");
  if (!name) return Response.json({ error: "Bitte deinen Namen eintragen." }, { status: 400 });
  if (RESERVED.has(normUid(name))) return Response.json({ error: "Dieser Name ist für das Sekretariat reserviert. Bitte einen anderen Namen nehmen." }, { status: 400 });
  if (!(await samePassword(password, env.HUB_PASSWORD))) {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO login_attempts (ip, at) VALUES (?1, ?2)").bind(ip, new Date().toISOString()),
      env.DB.prepare("DELETE FROM login_attempts WHERE at < ?1").bind(new Date(Date.now() - 86_400_000).toISOString()),
    ]);
    await new Promise((r) => setTimeout(r, 800));
    return Response.json({ error: "Das Passwort stimmt nicht." }, { status: 401 });
  }
  const user = await ensureUser(env, name);
  return Response.json({ ok: true, name: user.name }, { headers: { "Set-Cookie": await makeCookie(env, user.name), "cache-control": "no-store" } });
}

/* Zugang für Ben (Sekretariat): "Authorization: Bearer <Token>". In der Datenbank liegt nur der SHA-256-Hash
   des Tokens (meta.ben_token_hash). Neues Token = neuen Hash eintragen. */
export async function readToken(request: Request, env: Env): Promise<Session | null> {
  const h = request.headers.get("Authorization") || "";
  const m = h.match(/^Bearer\s+([A-Za-z0-9_-]{32,200})$/);
  if (!m) return null;
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k = 'ben_token_hash'").first<{ v: string }>();
  if (!row?.v) return null;
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(m[1])))).map((b) => b.toString(16).padStart(2, "0")).join("");
  let diff = hash.length ^ row.v.length;
  for (let i = 0; i < Math.min(hash.length, row.v.length); i++) diff |= hash.charCodeAt(i) ^ row.v.charCodeAt(i);
  return diff === 0 ? { name: "Ben", uid: "ben", iat: Math.floor(Date.now() / 1000) } : null;
}

/* Schlüssel für das Handy-Widget: gilt nur für GET /api/widget und POST /api/widget/abhaken, nur für die eigene Person.
   Er wird aus Name, Zähler und Signaturschlüssel berechnet und nirgends gespeichert. "Neuer Schlüssel" erhöht den
   Zähler, ein neues Hub-Passwort ändert den Signaturschlüssel: in beiden Fällen sind alte Widgets gesperrt. */
const widgetGen = async (env: Env, uid: string) =>
  Number((await env.DB.prepare("SELECT v FROM meta WHERE k = ?1").bind("widget_gen:" + uid).first<{ v: string }>())?.v ?? 0);
const widgetMsg = (uid: string, gen: number) => enc.encode(`widget\u0000${uid}\u0000${gen}`);

export async function widgetToken(env: Env, uid: string, renew = false): Promise<string> {
  if (renew) await env.DB.prepare("INSERT INTO meta (k, v) VALUES (?1, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + 1 AS TEXT)").bind("widget_gen:" + uid).run();
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(env), widgetMsg(uid, await widgetGen(env, uid)));
  return `w1.${b64url(enc.encode(uid))}.${b64url(sig)}`;
}

export async function readWidgetToken(request: Request, env: Env): Promise<Session | null> {
  if (!env.HUB_PASSWORD) return null;
  const m = (request.headers.get("Authorization") || "").match(/^Bearer\s+w1\.([A-Za-z0-9_-]{1,400})\.([A-Za-z0-9_-]{20,100})$/);
  if (!m) return null;
  try {
    const uid = new TextDecoder().decode(fromB64url(m[1]));
    if (!(await crypto.subtle.verify("HMAC", await hmacKey(env), fromB64url(m[2]), widgetMsg(uid, await widgetGen(env, uid))))) return null;
    const u = await env.DB.prepare("SELECT name FROM users WHERE uid = ?1 AND system = 0").bind(uid).first<{ name: string }>();
    return u ? { name: u.name, uid, iat: Math.floor(Date.now() / 1000) } : null;
  } catch { return null; }
}
