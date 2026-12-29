# HM Hub

Interner Hub der HeinzelMänner GmbH: Angebote für Entrümpelung und Badsanierung, Angebotsablage, PDF-Export und KI-Assistent. Läuft komplett auf Cloudflare und lässt sich als App installieren (Desktop und Handy).

## Aufbau

Ein Cloudflare Worker (`hm-sanierung-app`) liefert die Seiten aus `public/` aus und beantwortet `/api/*`.

| Teil | Wo | Was |
|---|---|---|
| Navigation | `public/hub.js`, `public/hub.css` | Gemeinsame Leiste oben auf allen Seiten (Übersicht, Angebotstool mit Unterreitern, Produktkatalog, Büro-Akademie) |
| Produktkatalog | `public/katalog/` | Katalog-Generator mit 468 Produktbildern, gespeicherte Kataloge über `/api/kataloge` |
| Seiten | `public/` | `index.html` (Hub-Start), `app.html` (Angebotsübersicht + Einstellungen), `angebot.html` (Entrümpelung), `bad.html` (Bad), `umzug.html` (einmaliger Datenumzug) |
| App | `public/manifest.webmanifest`, `public/sw.js`, `public/pwa.js` | Installierbar als App, Icons in `public/icons/` |
| Worker | `src/index.ts` | Router: statische Dateien oder API, Login-Prüfung für alles außer `login.html`, Icons und App-Dateien |
| API | `src/*.ts` | Ein Modul je Endpunkt |
| Datenbank | `migrations/` | Cloudflare D1 `hm-hub`: `settings`, `offers` (gelöschte bleiben als Archiv), `meta` (Nummernzähler) |
| PDF | `lib/pdf.ts` | Angebots-PDF mit pdf-lib |
| Login | `lib/auth.ts`, `public/login.html` | Gemeinsames Passwort, danach signiertes Cookie (400 Tage, verlängert sich bei Nutzung); max. 10 Fehlversuche je IP in 15 Min. |

API-Endpunkte: `GET /api/me`, `GET /api/kataloge`, `PUT|DELETE /api/kataloge/:id`, `POST /api/assistant` (Dashboard-Assistent), `POST /api/login`, `POST /api/logout`, `GET /api/state`, `PUT /api/settings`, `PUT /api/meta`, `PUT|DELETE /api/offers/:key`, `POST /api/angebot-pdf`, `POST /api/ki-angebot`, `POST /api/import`.

## Einrichtung

Erledigt: D1-Datenbank `hm-hub` (Tabellen angelegt, ID steht in `wrangler.toml`) und Worker `hm-sanierung-app`, der bei jedem Push auf `main` automatisch neu gebaut wird (Deploy-Befehl `npx wrangler deploy`).

Noch offen:

1. **Passwort festlegen:** Worker `hm-sanierung-app` → Settings → Variables and Secrets → Add → Typ **Secret**, Name `HUB_PASSWORD`, Wert = gemeinsames Passwort. Speichern und neu deployen.
2. **KI-Schlüssel:** genauso als Secret `ANTHROPIC_API_KEY` (aus console.anthropic.com). Damit laufen der Dashboard-Assistent (Modell `KI_MODEL_FAST`) und die Ausfüllhilfe im Rechner (`KI_MODEL`).
3. **Daten umziehen:** `/umzug.html` öffnen → „Alte Daten laden“ → „In den Hub übernehmen“.

Ohne `HUB_PASSWORD` bleibt alles außer der Login-Seite gesperrt. **Alle abmelden** (z. B. wenn jemand ausscheidet): `HUB_PASSWORD` ändern.

## Lokal entwickeln

```bash
npm install
npm run db:init:local
npm run dev            # http://localhost:8788, Login-Prüfung über .dev.vars (DEV_NO_AUTH=1) aus
npm test               # Rechner-Tests
npm run check          # Typprüfung
```

`.dev.vars` (nicht im Repo) enthält lokal `DEV_NO_AUTH=1` (oder `HUB_PASSWORD=...` zum Testen des Logins), optional `ANTHROPIC_API_KEY=...`.

## Nach dem Umzug

- Alte Lovable-App abschalten. Die alte Supabase-Tabelle `hm_shared` ist für jeden mit dem öffentlichen Schlüssel les- und schreibbar: dort die Daten löschen oder das Projekt entfernen.
- `public/umzug.html` und `functions/api/import.ts` können danach gelöscht werden.

## Projekte, Aufgaben, Sekretariat (Dez. 2026)

- **Aufgaben** `/aufgaben.html` – API `GET/POST /api/todos`, `PATCH/DELETE /api/todos/:id`
- **Projekte (Kanban)** `/projekte.html` – Standardspalten Anfrage → Besichtigung → Angebot → In Arbeit → Abrechnung → Erledigt, umbenennbar und erweiterbar (siehe „Eigene Spalten“).
  API `GET/POST /api/auftraege`, `GET/PATCH/DELETE /api/auftraege/:id`, Upload `POST /api/auftraege/:id/dokumente`
  (Rohdaten, Header `x-filename`, `x-kind`; max. 25 MB), `GET/DELETE /api/dokumente/:id`.
  Dokumente liegen im KV-Namespace `hm-hub-dokumente` (Binding `FILES`), weil R2 im Konto nicht aktiv ist.
- **Angebote für Ben** `GET /api/preise`, `GET/POST /api/angebote`, `GET/PATCH /api/angebote/:nr`, `GET /api/angebote/:nr/pdf`
- **Sekretariat** `GET/POST /api/sekretariat` – Laufberichte von Ben für die Übersicht: `zusammenfassung`, `meldungen` (`art`, `titel`, `text`, `neu`, `link`),
  `fragen` (`text`, `link`), `top_aufgaben` (`id`, `titel`, `due`), `ueberfaellig`, dazu `erledigt`, `probleme` und Zähler. Links nur innerhalb des Hubs. Ben ruft seit 23.12.2026 nicht mehr an.
- **Ben-Zugang**: `Authorization: Bearer <token>`. In D1 steht nur der SHA-256-Hash (`meta.ben_token_hash`).
  Neuer Token: Zufallswert erzeugen, Hash in `meta` schreiben, Token in Bens geplante Aufgabe eintragen.
- Assistent: Pop-up über „Assistent“ in der Navigation, mit Spracheingabe (Mikrofon) und Vorlesen.
- Migration `0004_projekte.sql` ist auf der Remote-D1 eingespielt.

## Konten, eigene Aufgaben, Kommentare, Glocke (Dez. 2026)

- Login: Name + gemeinsames Passwort. Der Name ist das Konto (Groß-/Kleinschreibung und Leerzeichen egal), Tabelle `users`.
  „Ben“ ist reserviert. `GET /api/personen` listet alle Konten.
- Aufgaben gehören einer Person (`assignee`) und haben einen Absender (`created_by`).
  `GET /api/todos?fuer=ich|alle|<Name>`, `?von=ich` (von mir vergeben), `?auftrag=<id>` (alle Personen).
  `POST/PATCH` mit `assignee` (Name). Ben legt ohne `assignee` für Jonas an.
- Kommentare: `GET/POST /api/todos/:id/kommentare`, `DELETE /api/kommentare/:id` (nur eigene).
- Glocke: `GET /api/benachrichtigungen`, `POST /api/benachrichtigungen/gelesen` (`{ids}` oder `{alle:true}`).
  Ausgelöst durch: Aufgabe zugewiesen, Aufgabe erledigt (an Absender), Kommentar, neue Anfrage von Ben (an alle), Ben-Bericht (an Jonas).
- Migration `0005_konten.sql` ist auf der Remote-D1 eingespielt.

## Kalender, Zeiträume, Papierkorb (Dez. 2026)

- **Kalender** `/kalender.html` (Monat/Liste): Projekte als Blocker über ihren Zeitraum (`start`–`end` im Auftrag; altes `due` wird als Einzeltag gelesen).
  Persönliche Termine aus `calendar_events` sieht nur die Person, der sie gehören (`owner` = uid).
  API `GET /api/kalender?from=&to=`; Ben schreibt Jonas' Google-Termine mit `PUT /api/kalender/termine` `{owner, from, to, events}` (ersetzt den Zeitraum).
  Migration `0006_kalender.sql` ist auf der Remote-D1 eingespielt.
- **Ben-Berichte** (`GET /api/sekretariat`) nur für Jonas; alle anderen bekommen 403, die Karte auf der Übersicht bleibt ausgeblendet.
- **Angebote löschen**: landen 14 Tage im Reiter „Gelöscht“ (`GET /api/offers-geloescht`, `POST /api/offers/:key/wiederherstellen`), danach endgültig entfernt.

## Kunden, @-Erwähnungen, Projekt-Pop-ups (Dez. 2026)

- Kunden (`/kunden.html`, Tabelle `customers`): `GET/POST /api/kunden`, `GET/PATCH/DELETE /api/kunden/:id`.
  Status wird berechnet: aktiv (Projekt in Arbeit/Abrechnung), interessent (nie beauftragt), ehemalig (beauftragt, alles erledigt), kontakt.
  Projekte tragen `customerId`; Anfragen mit Freitext-Kunde (z. B. von Ben) werden per Name automatisch zugeordnet oder angelegt.
- Aufgaben-Kommentare: `POST /api/todos/:id/kommentare` mit `mentions` (uids). Erwähnte werden Beteiligte (`todo_members`),
  sehen die Aufgabe in ihrer Liste und werden benachrichtigt. `DELETE /api/todos/:id/beteiligte/:uid`.
- Gemeinsame Pop-ups in `public/hm-ui.js`: Kunde wählen/anlegen, Projekt anlegen, Projekt-Vorschau (Kalender, Kundenakte).
- Übersicht: „Volumen offen“ = Auftragswerte aller nicht erledigten Projekte (netto).
- Migration `0007_kunden.sql` ist auf der Remote-D1 eingespielt.

## Finanzen (Dez. 2026)

- Nur für Jonas und Sascha (`seesFinance` in `lib/auth.ts`): für alle anderen ist der Menüpunkt ausgeblendet, `/finanzen.html` leitet zur Übersicht, `/api/finanzen*` antwortet 403. Rechnungen im Projekt und in der Kundenakte sehen weiterhin alle.
- Seite `/finanzen.html` (Navigation „Finanzen“, am Handy unter „Mehr“): alle Rechnungen an einem Ort.
  Kennzahlen je Zeitraum (Umsatz, Kosten, Ergebnis, offene Forderungen, offene eigene Rechnungen), Monatsdiagramm,
  „Jetzt kümmern“ (überfällig, bald fällig, ungeprüft), Kosten nach Art, Liste mit Filter/Suche, Ansicht „Nach Projekt“ (Ergebnis und Marge je Projekt), CSV-Export.
- **Rechnungen an Kunden** bleiben im Projekt (`jobs.data.invoices`), **Rechnungen an uns** liegen in der Tabelle `bills` (optional mit Projekt).
  Die Tabelle legt sich beim ersten Aufruf selbst an (Migration `0008_eingangsrechnungen.sql` nur zur Dokumentation).
- Beleg hochladen: `POST /api/finanzen/auslesen` (rohe Datei, Header `x-filename`) → KI liest aus, erkennt die Richtung und schlägt ein Projekt vor;
  Datei liegt bis zum Buchen unter dem Platzhalter-Projekt `_belege`. Buchen: `POST /api/finanzen/buchen` `{dir: "aus"|"ein", jobId, docId, nr, date, due, net, amount, …}`.
- `GET /api/finanzen`, `PATCH|DELETE /api/finanzen/ein/:id`, `PATCH|DELETE /api/finanzen/aus/:invoiceId` (mit `jobId` wird die Rechnung samt Datei in ein anderes Projekt verschoben).
- Fällig: steht kein Zahlungsziel auf der Rechnung, gelten 14 Tage ab Rechnungsdatum (in der Liste mit „~“ markiert).
- Deploy-Hinweis: Cloudflare baut jeden Commit nur einmal. Wird ein Zweig, der schon gebaut wurde, unverändert in `main` übernommen, startet kein neuer Build – dann einen neuen Commit auf `main` pushen.

## Eigene Spalten im Projekte-Board (Dez. 2026)

- Im Board: Spaltenname anklicken = umbenennen, „Weitere Spalte hinzufügen“ ganz rechts, Spaltenkopf ziehen = verschieben, „…“ = Farbe, Bedeutung, Position, Löschen. Am Handy über „Spalten“ in der Filterleiste.
- API: `GET/POST /api/spalten`, `PATCH/DELETE /api/spalten/:key` (`{label, color, art, vor}`; Löschen mit `?nach=<key>`, wenn Projekte darin liegen). Gespeichert in `meta.board_spalten`, keine Migration nötig.
- Der Schlüssel (`key`) ändert sich beim Umbenennen **nicht**. Ben, KI und Rechnungen arbeiten weiter mit `anfrage`, `besichtigung`, `angebot`, `arbeit`, `abrechnung`, `erledigt`; diese sechs sind nicht löschbar. `status` nimmt Schlüssel oder Namen an.
- Logik nie am Schlüssel festmachen, sondern an `art`: `vor` (noch kein Auftrag), `laufend`, `fertig`. Projekte liefern `art` und `spalte` (Name) mit; im Browser steht alles in `HMSpalten` (`public/hub.js`).

## Handy-Startseite und Widget (iPhone, Android) (Dez. 2026)

- Handy-Startseite: Karte „Heute“ (Zusammenfassung, Zahlen, Termine), dann Aufgaben, dann der Rest (`public/mobile.css`).
- `GET /api/widget` liefert diesen Überblick für die angemeldete Person. Bens Zusammenfassung bekommt nur Jonas, alle anderen einen Satz aus ihren Aufgaben und den laufenden Projekten.
- Widget: `/widget.html` führt durch die Einrichtung mit der App Scriptable, Vorlage `public/widget-iphone.js`. Der persönliche Schlüssel (`/api/widget/schluessel`, `POST` = neuer Schlüssel) gilt nur für `GET /api/widget` und `POST /api/widget/abhaken` (`{id}`, nur eigene offene Aufgaben, nur auf „Erledigt“) und wird mit einem neuen Hub-Passwort ungültig.
- Android: eigene kleine App im Ordner `android/` (Java, ohne Zusatzbibliotheken, ab Android 8), ausgeliefert als `public/hm-hub-widget.apk` (nur mit Anmeldung ladbar).
  Verbunden wird per Knopf auf `/widget.html` (`intent://verbinden?key=…`). Bauen: `ANDROID_HOME=… HM_KEYSTORE=… HM_KEYSTORE_PASS=… gradle -p android assembleRelease`, Tests: `gradle -p android testDebugUnitTest`.
  Für ein Update `versionCode` erhöhen und mit **demselben** Signaturschlüssel bauen (liegt bei Dung, nie ins Repository legen).
