package de.hmsanierung.hub;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.*;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = {28, 35}, qualifiers = "w411dp-h891dp-xhdpi")
public class WidgetTest {
    static final String KEY = "w1.am9uYXM.abcdefghijklmnopqrstuvwxyz012345";
    ServerSocket s; volatile int code = 200; volatile String auth = "", json; final java.util.List<String> posts = new java.util.concurrent.CopyOnWriteArrayList<>(); Context c;

    static String json() {
        LocalDate h = LocalDate.now(); StringBuilder a = new StringBuilder();
        String[][] t = {{"Angebot Beispiel nachfassen", h.minusDays(2) + "", "Hoch"}, {"Zahlung Test prüfen", h.minusDays(1) + "", "Mittel"}, {"Besichtigung Muster vorbereiten mit sehr langem Titel", h + "", "Hoch"},
            {"Kim Becker antworten", h + "", "Mittel"}, {"Material Praxis bestellen", h.plusDays(1) + "", "Mittel"}, {"Fotos hochladen", h.plusDays(9) + "", "Niedrig"}, {"Ohne Datum", null, "Niedrig"}};
        for (String[] x : t) a.append(a.length() > 0 ? "," : "").append("{\"id\":\"t").append(a.length()).append("\",\"titel\":\"").append(x[0]).append("\",\"due\":").append(x[1] == null ? "null" : "\"" + x[1] + "\"").append(",\"prio\":\"").append(x[2]).append("\"}");
        return "{\"name\":\"Jonas\",\"zusammenfassung\":\"Neue Anfrage von Kim Becker zur Entrümpelung. Am wichtigsten heute sind die Besichtigung bei Familie Muster und die offene Zahlung von Robin Test.\",\"zahlen\":{\"ueberfaellig\":2,\"heute\":2,\"offen\":7},\"termine\":[{\"titel\":\"Besichtigung Familie Muster\",\"zeit\":\"14:00\"}],\"aufgaben\":[" + a + "]}";
    }
    @Before public void vor() throws Exception {
        c = RuntimeEnvironment.getApplication(); Daten.trennen(c); json = json();
        s = new ServerSocket(0, 5, InetAddress.getByName("127.0.0.1"));
        Daten.BEDENKZEIT = 5000;
        Daten.basis = "http://127.0.0.1:" + s.getLocalPort();
        Thread t = new Thread(() -> { while (!s.isClosed()) try (Socket x = s.accept()) {
            BufferedReader r = new BufferedReader(new InputStreamReader(x.getInputStream()));
            String erste = r.readLine(); int len = 0;
            for (String z; (z = r.readLine()) != null && !z.isEmpty(); ) if (z.toLowerCase().startsWith("content-length: ")) len = Integer.parseInt(z.substring(16)); else if (z.startsWith("Authorization: ")) auth = z.substring(15);
            if (erste.startsWith("POST /api/widget/abhaken")) { char[] b = new char[len]; int n = 0; while (n < len) n += r.read(b, n, len - n); posts.add(new String(b)); }
            byte[] body = json.getBytes(StandardCharsets.UTF_8); OutputStream o = x.getOutputStream();
            o.write(("HTTP/1.1 " + code + " X\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n").getBytes()); o.write(body); o.flush();
        } catch (IOException e) { /* Server zu */ } });
        t.setDaemon(true); t.start();
    }
    @After public void nach() throws Exception { s.close(); Daten.basis = Daten.HUB; }

    View bild(String name, int w, int h) throws Exception {
        Bundle o = new Bundle(); o.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h); o.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, w);
        FrameLayout p = new FrameLayout(c); View v = HubWidget.bauen(c, o).apply(c, p); p.addView(v);
        float d = c.getResources().getDisplayMetrics().density; int W = (int) (w * d), H = (int) (h * d);
        p.measure(View.MeasureSpec.makeMeasureSpec(W, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(H, View.MeasureSpec.EXACTLY)); p.layout(0, 0, W, H);
        Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888); p.draw(new Canvas(b));
        File f = new File("build/bilder/" + name + "-" + android.os.Build.VERSION.SDK_INT + ".png"); f.getParentFile().mkdirs();
        try (OutputStream out = new FileOutputStream(f)) { b.compress(Bitmap.CompressFormat.PNG, 100, out); }
        // Nichts darf unten abgeschnitten sein
        ViewGroup l = v.findViewById(R.id.liste); assertTrue(name + " zu hoch: " + l.getBottom() + " von " + H, l.getBottom() <= H - 8 * d);
        return v;
    }
    static View zeileMit(View v, String titel) { ViewGroup l = v.findViewById(R.id.liste); for (int i = 0; i < l.getChildCount(); i++) if (t(l.getChildAt(i), R.id.titel).startsWith(titel)) return l.getChildAt(i); return null; }
    static String t(View v, int id) { return ((TextView) v.findViewById(id)).getText().toString(); }

    @Test public void ladenUndZeichnen() throws Exception {
        assertTrue(t(bild("getrennt", 300, 150), R.id.text).contains("verbinden"));
        assertEquals(Daten.KEIN_SCHLUESSEL, Daten.laden(c));
        Daten.verbinden(c, KEY); assertEquals(Daten.OK, Daten.laden(c)); assertEquals("Bearer " + KEY, auth);
        for (int[] g : new int[][]{{170, 110}, {300, 110}, {300, 200}, {340, 300}, {340, 420}}) {
            View v = bild("w" + g[0] + "x" + g[1], g[0], g[1]);
            assertEquals("2 überfällig", t(v, R.id.zahl)); assertTrue("mindestens eine Aufgabe bei " + g[1], ((ViewGroup) v.findViewById(R.id.liste)).getChildCount() >= 1);
        }
    }
    @Test @Config(qualifiers = "w411dp-h891dp-night-xhdpi") public void dunkel() throws Exception { Daten.verbinden(c, KEY); Daten.laden(c); bild("dunkel", 340, 300); }
    @Test public void fehlerfaelle() throws Exception {
        Daten.verbinden(c, KEY); Daten.laden(c);
        code = 500; assertEquals(Daten.NICHT_ERREICHBAR, Daten.laden(c)); assertNotNull("letzter Stand bleibt", Daten.letzter(c));
        code = 401; assertEquals(Daten.UNGUELTIG, Daten.laden(c)); assertNull(Daten.letzter(c)); assertTrue(t(bild("ungueltig", 300, 150), R.id.text).contains("neu verbinden"));
        code = 200; json = "<html>kaputt"; Daten.verbinden(c, KEY); assertEquals(Daten.NICHT_ERREICHBAR, Daten.laden(c));
    }
    @Test public void verbindenPerLink() throws Exception {
        Activity a = Robolectric.buildActivity(MainActivity.class, new Intent(Intent.ACTION_VIEW, Uri.parse("hmhub://verbinden?key=" + KEY))).setup().get();
        for (int i = 0; i < 50 && Daten.letzter(c) == null; i++) Thread.sleep(50);
        Thread.sleep(200); shadowOf(android.os.Looper.getMainLooper()).idle();
        assertTrue(t(a.getWindow().getDecorView(), R.id.status).startsWith("Verbunden als Jonas"));
        View d = a.getWindow().getDecorView(); Bitmap b = Bitmap.createBitmap(d.getWidth(), d.getHeight(), Bitmap.Config.ARGB_8888); d.draw(new Canvas(b));
        try (OutputStream out = new FileOutputStream("build/bilder/app-" + android.os.Build.VERSION.SDK_INT + ".png")) { b.compress(Bitmap.CompressFormat.PNG, 100, out); }
        Daten.trennen(c);
        Activity k = Robolectric.buildActivity(MainActivity.class, new Intent(Intent.ACTION_VIEW, Uri.parse("hmhub://verbinden?key=quatsch"))).setup().get();
        assertEquals("", Daten.schluessel(c)); assertNotNull(k);
    }
    @Test public void abhaken() throws Exception {
        Daten.verbinden(c, KEY); Daten.laden(c);
        String id = Daten.letzter(c).getJSONArray("aufgaben").getJSONObject(0).getString("id"), id2 = Daten.letzter(c).getJSONArray("aufgaben").getJSONObject(1).getString("id");
        assertNotEquals(id, id2);
        // Tippen und zurücknehmen: nichts geht raus
        assertTrue(Daten.umschalten(c, id)); assertTrue(t(bild("gehakt", 340, 300).findViewById(R.id.liste), R.id.wann).length() > 0);
        assertTrue(Daten.senden(c)); assertEquals("Bedenkzeit", 0, posts.size());
        assertFalse(Daten.umschalten(c, id)); Daten.BEDENKZEIT = 0; assertTrue(Daten.senden(c)); assertEquals(0, posts.size());
        // Hub nicht erreichbar: bleibt vorgemerkt
        assertTrue(Daten.umschalten(c, id)); code = 500; assertFalse(Daten.senden(c)); assertNotEquals(0, Daten.gehakt(c, id));
        // Wieder da: genau diese Aufgabe, danach aus Liste und Zahl raus
        code = 200; posts.clear(); assertTrue(Daten.senden(c)); assertEquals(1, posts.size()); assertEquals(id, new org.json.JSONObject(posts.get(0)).getString("id"));
        assertEquals(0, Daten.gehakt(c, id)); assertEquals(id2, Daten.letzter(c).getJSONArray("aufgaben").getJSONObject(0).getString("id")); assertEquals(1, Daten.letzter(c).getJSONObject("zahlen").getInt("ueberfaellig"));
        assertTrue(Daten.senden(c)); assertEquals(1, posts.size());
    }
    @Test public void tippenImWidget() throws Exception {
        Daten.verbinden(c, KEY); Daten.laden(c); Daten.BEDENKZEIT = 100;
        AppWidgetManager m = AppWidgetManager.getInstance(c); int w = shadowOf(m).createWidget(HubWidget.class, R.layout.widget);
        HubWidget.zeichnen(c); View v = shadowOf(m).getViewFor(w); String id = Daten.letzter(c).getJSONArray("aufgaben").getJSONObject(0).getString("id");
        ViewGroup l = v.findViewById(R.id.liste); View z = null; for (int i = 0; i < l.getChildCount() && z == null; i++) if (t(l.getChildAt(i), R.id.titel).startsWith("Angebot")) z = l.getChildAt(i);
        z.findViewById(R.id.punkt).performClick(); shadowOf(android.os.Looper.getMainLooper()).idle();
        java.util.List<Intent> gesendet = shadowOf((android.app.Application) c).getBroadcastIntents(); Intent tipp = gesendet.get(gesendet.size() - 1);
        assertEquals(HubWidget.HAKEN, tipp.getAction()); assertEquals(HubWidget.class.getName(), tipp.getComponent().getClassName());
        new HubWidget().onReceive(c, tipp);
        assertEquals("Rückgängig", t(zeileMit(bild("tipp", 340, 300), "Angebot"), R.id.wann));
        assertNotEquals("Tippen auf den Kreis merkt vor", 0, Daten.gehakt(c, id));
        assertNotNull(c.getSystemService(android.app.job.JobScheduler.class).getPendingJob(2));
        Thread.sleep(700); assertNotNull(c.getSystemService(android.app.job.JobScheduler.class).getPendingJob(android.os.Build.VERSION.SDK_INT >= 31 ? 3 : 1));
    }
    @Test public void datum() { LocalDate h = LocalDate.of(2026, 12, 29); assertEquals("gestern", HubWidget.wann("2026-12-28", h)); assertEquals("seit 5 Tagen", HubWidget.wann("2026-12-24", h)); assertEquals("morgen", HubWidget.wann("2026-12-30", h)); assertEquals("02.01.", HubWidget.wann("2027-01-02", h)); assertEquals("", HubWidget.wann("", h)); }
}
