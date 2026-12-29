package de.hmsanierung.hub;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Schlüssel, letzter Stand und Abruf. Der Schlüssel darf im Hub nur den Kurzüberblick lesen und eigene Aufgaben abhaken. */
final class Daten {
    static final String HUB = "https://hm-sanierung-app.dung-78d.workers.dev";
    static final int OK = 0, KEIN_SCHLUESSEL = 1, UNGUELTIG = 2, NICHT_ERREICHBAR = 3;
    /** Nur für Tests umstellbar */
    static String basis = HUB;

    private static SharedPreferences p(Context c) { return c.getSharedPreferences("hub", Context.MODE_PRIVATE); }
    static String schluessel(Context c) { return p(c).getString("key", ""); }
    static long stand(Context c) { return p(c).getLong("at", 0); }
    static boolean ungueltig(Context c) { return p(c).getBoolean("ungueltig", false); }
    static JSONObject letzter(Context c) {
        try { String s = p(c).getString("json", ""); return s.isEmpty() ? null : new JSONObject(s); } catch (Exception e) { return null; }
    }
    static boolean gueltigeForm(String k) { return k != null && k.matches("w1\\.[A-Za-z0-9_-]{1,400}\\.[A-Za-z0-9_-]{20,100}"); }
    static void verbinden(Context c, String key) { p(c).edit().clear().putString("key", key).commit(); }
    static void trennen(Context c) { p(c).edit().clear().commit(); }

    /** Nicht im Haupt-Thread aufrufen */
    static int laden(Context c) {
        String key = schluessel(c);
        if (key.isEmpty()) return KEIN_SCHLUESSEL;
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(basis + "/api/widget").openConnection();
            h.setConnectTimeout(12000); h.setReadTimeout(12000); h.setInstanceFollowRedirects(false); h.setUseCaches(false);
            h.setRequestProperty("Authorization", "Bearer " + key);
            int code = h.getResponseCode();
            if (code == 401) {
                if (key.equals(schluessel(c))) p(c).edit().putBoolean("ungueltig", true).remove("json").commit();
                return UNGUELTIG;
            }
            if (code != 200) return NICHT_ERREICHBAR;
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            try (InputStream in = h.getInputStream()) { byte[] b = new byte[8192]; for (int n; (n = in.read(b)) > 0 && o.size() < 500_000; ) o.write(b, 0, n); }
            String s = new String(o.toByteArray(), StandardCharsets.UTF_8);
            new JSONObject(s).getJSONObject("zahlen");
            // Wurde inzwischen neu verbunden, gehört diese Antwort zum alten Schlüssel
            if (key.equals(schluessel(c))) p(c).edit().putString("json", s).putLong("at", System.currentTimeMillis()).putBoolean("ungueltig", false).commit();
            return OK;
        } catch (Exception e) { return NICHT_ERREICHBAR; } finally { if (h != null) h.disconnect(); }
    }
    /* ---- Abhaken: erst vormerken, nach kurzer Bedenkzeit an den Hub schicken. Ohne Netz bleibt es vorgemerkt. ---- */
    static long BEDENKZEIT = 5000;
    /** 0 = nicht vorgemerkt, sonst Zeitpunkt des Tippens; -1 = wird gerade gesendet */
    static long gehakt(Context c, String id) { return haken(c).optLong(id, 0); }
    private static JSONObject haken(Context c) { try { return new JSONObject(p(c).getString("haken", "{}")); } catch (Exception e) { return new JSONObject(); } }
    private static void setze(Context c, String id, long wert) {
        JSONObject h = haken(c);
        try { if (wert == 0) h.remove(id); else h.put(id, wert); } catch (Exception e) { return; }
        p(c).edit().putString("haken", h.toString()).commit();
    }
    /** Tippen auf den Kreis: vormerken oder zurücknehmen. Liefert true, wenn vorgemerkt wurde. */
    static synchronized boolean umschalten(Context c, String id) {
        long g = gehakt(c, id);
        if (g == -1) return false;
        setze(c, id, g == 0 ? System.currentTimeMillis() : 0);
        return g == 0;
    }
    private static synchronized List<String> faellige(Context c) {
        List<String> l = new ArrayList<>(); JSONObject h = haken(c); JSONArray n = h.names();
        for (int i = 0; n != null && i < n.length(); i++) {
            String id = n.optString(i);
            // -1 kann nur von einem abgebrochenen Senden stammen, weil senden() nie doppelt läuft
            if (h.optLong(id) == -1 || Math.abs(System.currentTimeMillis() - h.optLong(id)) >= BEDENKZEIT) { l.add(id); setze(c, id, -1); }
        }
        return l;
    }
    private static synchronized void fertig(Context c, String key, String id, boolean erledigt) {
        if (!key.equals(schluessel(c))) return;
        setze(c, id, erledigt ? 0 : 1);   // 1 = alt genug, beim nächsten Mal wieder versuchen
        if (!erledigt) return;
        // Sofort aus dem gemerkten Stand nehmen, falls das Neuladen danach scheitert
        try {
            JSONObject d = letzter(c); if (d == null) return;
            JSONArray alt = d.getJSONArray("aufgaben"), neu = new JSONArray(); JSONObject z = d.getJSONObject("zahlen"); String heute = java.time.LocalDate.now().toString();
            for (int i = 0; i < alt.length(); i++) {
                JSONObject a = alt.getJSONObject(i);
                if (!id.equals(a.optString("id"))) { neu.put(a); continue; }
                String due = a.isNull("due") ? "" : a.optString("due"), k = due.isEmpty() ? null : due.compareTo(heute) < 0 ? "ueberfaellig" : due.equals(heute) ? "heute" : null;
                if (k != null) z.put(k, Math.max(0, z.optInt(k) - 1));
            }
            p(c).edit().putString("json", d.put("aufgaben", neu).toString()).commit();
        } catch (Exception e) { /* nächster Abruf bringt den richtigen Stand */ }
    }
    private static final Object SENDEN = new Object();
    /** Schickt alles, dessen Bedenkzeit um ist. Nicht im Haupt-Thread aufrufen. false = Hub nicht erreichbar, später noch einmal */
    static boolean senden(Context c) {
        synchronized (SENDEN) {
            String key = schluessel(c); boolean gut = true;
            if (key.isEmpty()) return true;
            for (String id : faellige(c)) {
                int code = 0; HttpURLConnection h = null;
                try {
                    h = (HttpURLConnection) new URL(basis + "/api/widget/abhaken").openConnection();
                    h.setRequestMethod("POST"); h.setDoOutput(true); h.setConnectTimeout(12000); h.setReadTimeout(12000); h.setInstanceFollowRedirects(false);
                    h.setRequestProperty("Authorization", "Bearer " + key); h.setRequestProperty("Content-Type", "application/json");
                    h.getOutputStream().write(new JSONObject().put("id", id).toString().getBytes(StandardCharsets.UTF_8));
                    code = h.getResponseCode();
                } catch (Exception e) { /* kein Netz */ } finally { if (h != null) h.disconnect(); }
                // 404: gibt es nicht mehr. Andere Fehler (Netz, Server) später wiederholen
                boolean ok = code == 200 || code == 404;
                fertig(c, key, id, ok); gut &= ok || code == 401;
            }
            return gut;
        }
    }
    private Daten() {}
}
