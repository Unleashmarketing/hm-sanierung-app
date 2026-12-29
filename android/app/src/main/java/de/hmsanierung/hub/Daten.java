package de.hmsanierung.hub;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Schlüssel, letzter Stand und Abruf. Der Schlüssel darf im Hub nur den Kurzüberblick lesen. */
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
    private Daten() {}
}
