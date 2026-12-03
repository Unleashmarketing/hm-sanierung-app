# HM Hub

Interner Hub der HeinzelMänner GmbH: Angebote für Entrümpelung und Badsanierung, Angebotsablage, PDF-Export und KI-Assistent. Läuft komplett auf Cloudflare und lässt sich als App installieren (Desktop und Handy).

## Aufbau

Ein Cloudflare Worker (`hm-sanierung-app`) liefert die Seiten aus `public/` aus und beantwortet `/api/*`.

| Teil | Wo | Was |
|---|---|---|
| Seiten | `public/` | `index.html` (Hub-Start), `app.html` (Angebotsübersicht + Einstellungen), `angebot.html` (Entrümpelung), `bad.html` (Bad), `umzug.html` (einmaliger Datenumzug) |
| App | `public/manifest.webmanifest`, `public/sw.js`, `public/pwa.js` | Installierbar als App, Icons in `public/icons/` |
| Worker | `src/index.ts` | Router: statische Dateien oder API, Login-Prüfung |
| API | `src/*.ts` | Ein Modul je Endpunkt |
| Datenbank | `migrations/` | Cloudflare D1 `hm-hub`: `settings`, `offers` (gelöschte bleiben als Archiv), `meta` (Nummernzähler) |
| PDF | `lib/pdf.ts` | Angebots-PDF mit pdf-lib |
| Login | `lib/auth.ts` | Prüft das Cloudflare-Access-Token bei jeder API-Anfrage |

API-Endpunkte: `GET /api/state`, `PUT /api/settings`, `PUT /api/meta`, `PUT|DELETE /api/offers/:key`, `POST /api/angebot-pdf`, `POST /api/ki-angebot`, `POST /api/import`.

## Einrichtung

Erledigt: D1-Datenbank `hm-hub` (Tabellen angelegt, ID steht in `wrangler.toml`) und Worker `hm-sanierung-app`, der bei jedem Push auf `main` automatisch neu gebaut wird (Deploy-Befehl `npx wrangler deploy`).

Noch offen:

1. **Login (Cloudflare Access):** Zero Trust → Access → Applications → Add → Self-hosted. Domain = Adresse des Workers (`hm-sanierung-app.<konto>.workers.dev`). Policy „Allow“ mit den E-Mail-Adressen der Mitarbeiter, Anmeldung per „One-time PIN“. Danach den **Application Audience (AUD) Tag** kopieren.
2. **Werte eintragen:** In `wrangler.toml` unter `[vars]` `ACCESS_TEAM_DOMAIN` (`<team>.cloudflareaccess.com`) und `ACCESS_AUD` setzen und pushen.
3. **KI-Schlüssel:** Worker → Settings → Variables and Secrets → Secret `ANTHROPIC_API_KEY` (aus console.anthropic.com).
4. **Daten umziehen:** `/umzug.html` öffnen → „Alte Daten laden“ → „In den Hub übernehmen“.

Ohne `ACCESS_TEAM_DOMAIN` und `ACCESS_AUD` bleibt die API absichtlich komplett gesperrt.

## Lokal entwickeln

```bash
npm install
npm run db:init:local
npm run dev            # http://localhost:8788, Login-Prüfung über .dev.vars (DEV_NO_AUTH=1) aus
npm test               # Rechner-Tests
npm run check          # Typprüfung
```

`.dev.vars` (nicht im Repo) enthält lokal nur `DEV_NO_AUTH=1`, optional `ANTHROPIC_API_KEY=...`.

## Nach dem Umzug

- Alte Lovable-App abschalten. Die alte Supabase-Tabelle `hm_shared` ist für jeden mit dem öffentlichen Schlüssel les- und schreibbar: dort die Daten löschen oder das Projekt entfernen.
- `public/umzug.html` und `functions/api/import.ts` können danach gelöscht werden.
