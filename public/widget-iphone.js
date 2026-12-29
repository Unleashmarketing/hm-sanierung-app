// HM Hub: Widget für den iPhone-Home-Bildschirm (App "Scriptable")
// Zeigt Zusammenfassung und wichtigste Aufgaben. Der Schlüssel darf nur diesen Überblick lesen und eigene Aufgaben abhaken.
// Bitte nicht weitergeben. Neuen Schlüssel erzeugen: im Hub unter Mehr, Widget fürs Handy.
const HUB = "__HUB__";
const KEY = "__KEY__";

const FAMILY = config.widgetFamily || "large";
const LOCK = FAMILY.startsWith("accessory");
const C = (hell, dunkel) => Color.dynamic(new Color(hell), new Color(dunkel));
const BG = C("#FFFFFF", "#16212A"), INK = C("#1C2B36", "#F4F6F8"), MUTED = C("#56636A", "#A9B4BC");
const GOLD = C("#8A6A36", "#E3C48F"), RED = C("#B3261E", "#FF8A80");

// Letzten Stand merken, damit das Widget auch ohne Netz etwas zeigt
const fm = FileManager.local();
const FILE = fm.joinPath(fm.documentsDirectory(), "hm-hub-widget.json");

async function laden() {
  const r = new Request(HUB + "/api/widget");
  r.headers = { Authorization: "Bearer " + KEY };
  r.timeoutInterval = 15;
  try {
    const d = await r.loadJSON();
    const code = r.response ? r.response.statusCode : 0;
    if (code === 401) return { fehler: "Schlüssel abgelaufen. Bitte im Hub das Widget neu einrichten." };
    if (code !== 200 || !d.zahlen) throw new Error("Antwort " + code);
    fm.writeString(FILE, JSON.stringify(d));
    return { d, alt: false };
  } catch (e) {
    if (fm.fileExists(FILE)) return { d: JSON.parse(fm.readString(FILE)), alt: true };
    return { fehler: "HM Hub gerade nicht erreichbar." };
  }
}

function text(box, inhalt, font, farbe, zeilen) {
  const t = box.addText(String(inhalt));
  t.font = font; if (farbe && !LOCK) t.textColor = farbe;
  if (zeilen) t.lineLimit = zeilen;
  return t;
}
function wann(due, heute) {
  if (!due) return "";
  const n = Math.round((new Date(due + "T12:00:00") - new Date(heute + "T12:00:00")) / 864e5);
  if (n < 0) return n === -1 ? "gestern" : "seit " + -n + " T.";
  if (n === 0) return "heute";
  if (n === 1) return "morgen";
  return due.slice(8, 10) + "." + due.slice(5, 7) + ".";
}
function kopf(w, d, alt) {
  const z = w.addStack(); z.centerAlignContent();
  text(z, "HM Hub", Font.boldSystemFont(12), GOLD);
  z.addSpacer();
  const n = d.zahlen;
  if (n.ueberfaellig) text(z, n.ueberfaellig + " überfällig", Font.boldSystemFont(12), RED);
  else text(z, n.heute ? n.heute + " heute" : "nichts fällig", Font.mediumSystemFont(12), MUTED);
  if (alt) text(z, " · offline", Font.mediumSystemFont(12), MUTED);
}
function aufgaben(w, d, max) {
  if (!d.aufgaben.length) { text(w, "Keine offenen Aufgaben.", Font.mediumSystemFont(13), MUTED); return; }
  d.aufgaben.slice(0, max).forEach((a, i) => {
    if (i) w.addSpacer(1);
    const z = w.addStack(); z.centerAlignContent();
    z.url = HUB + "/aufgaben.html?aufgabe=" + encodeURIComponent(a.id);
    const spaet = a.due && a.due < d.heute;
    // Der Kreis öffnet kurz Scriptable und hakt dort ab, der Rest der Zeile öffnet die Aufgabe im Hub
    const k = z.addStack(); k.url = hakenUrl(a); k.setPadding(3, 0, 3, 7);
    text(k, "○", Font.systemFont(15), a.prio === "Hoch" ? RED : MUTED);
    text(z, a.titel, Font.mediumSystemFont(13), INK, 1);
    z.addSpacer();
    text(z, wann(a.due, d.heute), Font.semiboldSystemFont(11), spaet ? RED : MUTED, 1);
  });
}

function hakenUrl(a) {
  const u = URLScheme.forRunningScript();
  return u + (u.includes("?") ? "&" : "?") + "haken=" + encodeURIComponent(a.id) + "&titel=" + encodeURIComponent(a.titel);
}
async function melden(titel, text) {
  const m = new Alert(); m.title = titel; if (text) m.message = text; m.addAction("OK"); await m.present();
}
async function abhaken(id, titel) {
  const f = new Alert();
  f.title = "Aufgabe abhaken?"; f.message = titel || "";
  f.addAction("Abhaken"); f.addCancelAction("Abbrechen");
  if ((await f.present()) !== 0) return;
  const r = new Request(HUB + "/api/widget/abhaken");
  r.method = "POST"; r.timeoutInterval = 15;
  r.headers = { Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
  r.body = JSON.stringify({ id });
  let code = 0;
  try { await r.loadString(); code = r.response.statusCode; } catch (e) { /* kein Netz */ }
  if (code === 200) await melden("Erledigt ✓", "Das Widget zeigt es, sobald das iPhone es das nächste Mal aktualisiert.");
  else if (code === 401) await melden("Schlüssel abgelaufen", "Bitte im Hub das Widget neu einrichten.");
  else if (code === 404) await melden("Nicht gefunden", "Die Aufgabe gibt es nicht mehr oder sie liegt nicht mehr in deiner Liste.");
  else await melden("Nicht gespeichert", "Der HM Hub ist gerade nicht erreichbar. Bitte später noch einmal versuchen.");
}

async function bauen() {
  const w = new ListWidget();
  w.url = HUB + "/";
  if (!LOCK) { w.backgroundColor = BG; w.setPadding(14, 15, 12, 15); }
  w.refreshAfterDate = new Date(Date.now() + 20 * 60 * 1000);
  const { d, alt, fehler } = await laden();
  if (fehler) { text(w, "HM Hub", Font.boldSystemFont(12), GOLD); w.addSpacer(4); text(w, fehler, Font.mediumSystemFont(13), INK); return w; }

  if (LOCK) {
    const n = d.zahlen, a = d.aufgaben[0];
    if (FAMILY === "accessoryRectangular") {
      text(w, n.ueberfaellig ? n.ueberfaellig + " überfällig, " + n.heute + " heute" : n.heute + " heute fällig", Font.boldSystemFont(13), null, 1);
      if (a) text(w, a.titel, Font.systemFont(12), null, 2);
    } else if (FAMILY === "accessoryCircular") {
      const t = text(w, n.ueberfaellig + n.heute, Font.boldSystemFont(22)); t.centerAlignText();
      const u = text(w, "fällig", Font.systemFont(9)); u.centerAlignText();
    } else text(w, n.ueberfaellig + n.heute + " Aufgaben fällig", Font.systemFont(12), null, 1);
    return w;
  }

  kopf(w, d, alt);
  w.addSpacer(6);
  if (FAMILY === "small") {
    d.aufgaben.length ? d.aufgaben.slice(0, 3).forEach((a, i) => {
      if (i) w.addSpacer(5);
      text(w, a.titel, Font.mediumSystemFont(13), a.due && a.due < d.heute ? RED : INK, 2);
    }) : text(w, "Keine offenen Aufgaben.", Font.mediumSystemFont(13), MUTED);
  } else if (FAMILY === "medium") {
    text(w, d.zusammenfassung, Font.semiboldSystemFont(12), INK, 3);
    w.addSpacer(7);
    aufgaben(w, d, 3);
  } else {
    text(w, d.zusammenfassung, Font.semiboldSystemFont(14), INK, 6);
    if (d.termine.length) {
      w.addSpacer(9);
      d.termine.slice(0, 2).forEach((t) => text(w, (t.zeit || "Heute") + "  " + t.titel, Font.semiboldSystemFont(12), GOLD, 1));
    }
    w.addSpacer(10);
    text(w, "Aufgaben", Font.boldSystemFont(12), MUTED);
    w.addSpacer(5);
    aufgaben(w, d, 6);
  }
  w.addSpacer();
  return w;
}

const haken = config.runsInApp ? args.queryParameters.haken : null;
if (haken) await abhaken(haken, args.queryParameters.titel);
const widget = await bauen();
if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget);
else await widget.presentLarge();
Script.complete();
