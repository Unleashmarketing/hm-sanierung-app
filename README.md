# HM Hub

Interner Hub der HeinzelMänner GmbH: Angebote für Entrümpelung und Badsanierung, Angebotsablage, PDF-Export und KI-Assistent. Läuft komplett auf Cloudflare und lässt sich als App installieren (Desktop und Handy).

## Aufbau

| Teil | Wo | Was |
|---|---|---|
| Seiten | `public/` | `index.html` (Hub-Start), `app.html` (Angebotsübersicht + Einstellungen), `angebot.html` (Entrümpelung), `bad.html` (Bad), `umzug.html` (einmaliger Datenumzug) |
| App | `public/manifest.webmanifest`, `public/sw.js`, `public/pwa.js` | Installierbar als App, Icons in `public/icons/` |
| API | `functions/api/` | Cloudflare Pages Functions, alle hinter Cloudflare Access |
| Datenbank | `migrations/` | Cloudflare D1: `settings`, `offers` (gelöschte bleiben als Archiv), `meta` (Nummernzähler) |
| PDF | `lib/pdf.ts` | Angebots-PDF mit pdf-lib |
| Login | `lib/auth.ts` | Prüft das Cloudflare-Access-Token bei jeder API-Anfrage |

API-Endpunkte: `GET /api/state`, `PUT /api/settings`, `PUT /api/meta`, `PUT|DELETE /api/offers/:key`, `POST /api/angebot-pdf`, `POST /api/ki-angebot`, `POST /api/import`.

## Einrichtung (einmalig)

1. **Datenbank anlegen:** Cloudflare-Dashboard → Storage & Databases → D1 → „Create“, Name `hm-hub`. Die angezeigte Database-ID in `wrangler.toml` bei `database_id` eintragen.
2. **Tabellen anlegen:** In D1 → `hm-hub` → Console den Inhalt von `migrations/0001_init.sql` ausführen (oder `npm run db:init`).
3. **Pages-Projekt:** Workers & Pages → Create → Pages → „Connect to Git“ → Repo `hm-sanierung-app` wählen, Projektname `hm-hub`. Build-Befehl leer lassen, Ausgabeordner `public`. Nach dem ersten Deploy läuft der Hub unter `hm-hub.pages.dev`.
4. **Datenbank verbinden:** Pages-Projekt → Settings → Bindings → D1 database → Variable `DB` → Datenbank `hm-hub`.
5. **Login (Cloudflare Access):** Zero Trust → Access → Applications → Add → Self-hosted. Domain `hm-hub.pages.dev`. Policy „Allow“ mit den E-Mail-Adressen der Mitarbeiter, Login per „One-time PIN“ (Code per Mail).
   Danach in der Anwendung den **Application Audience (AUD) Tag** kopieren.
6. **Variablen setzen:** Pages-Projekt → Settings → Variables and Secrets:
   - `ACCESS_TEAM_DOMAIN` = `<team>.cloudflareaccess.com` (steht unter Zero Trust → Settings → Custom Pages)
   - `ACCESS_AUD` = der AUD-Tag aus Schritt 5
   - `ANTHROPIC_API_KEY` = Schlüssel aus console.anthropic.com (als **Secret**), für den KI-Assistenten
   - optional `KI_MODEL` (Standard `claude-sonnet-5-5`)
   Danach einmal neu deployen.
7. **Daten umziehen:** `https://hm-hub.pages.dev/umzug.html` öffnen → „Alte Daten laden“ → „In den Hub übernehmen“.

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
