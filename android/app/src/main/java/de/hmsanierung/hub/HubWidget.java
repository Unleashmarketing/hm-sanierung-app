package de.hmsanierung.hub;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.Locale;

public class HubWidget extends AppWidgetProvider {
    static final String NEU = "de.hmsanierung.hub.NEU", HAKEN = "de.hmsanierung.hub.HAKEN";

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) m.updateAppWidget(id, bauen(c, m.getAppWidgetOptions(id))); LadeJob.starten(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { m.updateAppWidget(id, bauen(c, o)); }
    @Override public void onReceive(Context c, Intent i) {
        if (NEU.equals(i.getAction())) { LadeJob.sofort(c); return; }
        if (HAKEN.equals(i.getAction()) && i.getData() != null) { haken(c, i.getData().getSchemeSpecificPart()); return; }
        super.onReceive(c, i);
    }

    private void haken(Context c, String id) {
        boolean an = Daten.umschalten(c, id);
        zeichnen(c);
        if (!an) return;
        LadeJob.spaeter(c);
        PendingResult r = goAsync();
        new Thread(() -> {
            try { Thread.sleep(Daten.BEDENKZEIT + 200); } catch (InterruptedException e) { /* dann übernimmt spaeter() */ }
            if (Daten.gehakt(c, id) != 0) LadeJob.sofort(c);
            if (r != null) r.finish();
        }).start();
    }

    static void zeichnen(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, HubWidget.class))) m.updateAppWidget(id, bauen(c, m.getAppWidgetOptions(id)));
    }

    private static PendingIntent oeffnen(Context c, String pfad) {
        return PendingIntent.getActivity(c, 0, new Intent(Intent.ACTION_VIEW, Uri.parse(Daten.HUB + pfad)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static String wann(String due, LocalDate heute) {
        if (due == null || due.length() < 10) return "";
        long n;
        try { n = ChronoUnit.DAYS.between(heute, LocalDate.parse(due.substring(0, 10))); } catch (Exception e) { return ""; }
        if (n == -1) return "gestern";
        if (n < 0) return "seit " + -n + " Tagen";
        if (n == 0) return "heute";
        if (n == 1) return "morgen";
        return due.substring(8, 10) + "." + due.substring(5, 7) + ".";
    }

    static RemoteViews bauen(Context c, Bundle o) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.removeAllViews(R.id.liste);
        v.setTextViewText(R.id.stand, ""); v.setTextViewText(R.id.zahl, "");
        v.setOnClickPendingIntent(R.id.neu, PendingIntent.getBroadcast(c, 1, new Intent(c, HubWidget.class).setAction(NEU), PendingIntent.FLAG_IMMUTABLE));
        JSONObject d = Daten.letzter(c);
        if (Daten.schluessel(c).isEmpty() || Daten.ungueltig(c) || d == null) {
            boolean warten = !Daten.schluessel(c).isEmpty() && !Daten.ungueltig(c);
            v.setTextViewText(R.id.text, warten ? "Wird geladen …" : Daten.ungueltig(c) ? "Der Zugang gilt nicht mehr. Hier tippen und neu verbinden." : "Hier tippen und mit dem HM Hub verbinden.");
            v.setInt(R.id.text, "setMaxLines", 4);
            v.setViewVisibility(R.id.neu, warten ? View.VISIBLE : View.GONE);
            v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
            return v;
        }
        v.setViewVisibility(R.id.neu, View.VISIBLE);
        v.setOnClickPendingIntent(android.R.id.background, oeffnen(c, "/"));

        LocalDate heute = LocalDate.now();
        JSONObject z = d.optJSONObject("zahlen");
        int spaet = z == null ? 0 : z.optInt("ueberfaellig"), jetzt = z == null ? 0 : z.optInt("heute");
        v.setTextViewText(R.id.zahl, spaet > 0 ? spaet + " überfällig" : jetzt > 0 ? jetzt + " heute" : "nichts fällig");
        v.setTextColor(R.id.zahl, c.getColor(spaet > 0 ? R.color.red : R.color.muted));
        // Uhrzeit nur zeigen, wenn der Stand alt ist (z. B. länger ohne Netz)
        long at = Daten.stand(c);
        if (System.currentTimeMillis() - at > 3 * 3600_000L) v.setTextViewText(R.id.stand, "Stand " + new SimpleDateFormat("EE HH:mm", Locale.GERMANY).format(new Date(at)));

        // Platz einteilen: Kopf und Ränder 50, Zeile 34, Textzeile etwa 18 dp (größer, wenn die Schrift am Handy größer gestellt ist)
        int hoehe = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        int breite = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        if (hoehe <= 0) hoehe = 200;
        if (breite <= 0) breite = 300;
        float schrift = Math.max(1f, c.getResources().getConfiguration().fontScale);
        boolean schmal = breite < 230;   // wenig Breite: ohne Pfeil, Verzug kurz
        if (schmal) v.setViewVisibility(R.id.neu, View.GONE);
        int frei = hoehe - 50;
        String text = d.optString("zusammenfassung");
        JSONArray auf = d.optJSONArray("aufgaben"), ter = d.optJSONArray("termine");
        int nAuf = auf == null ? 0 : auf.length(), nTer = ter == null ? 0 : ter.length();
        int textZeilen = (int) Math.ceil(text.length() * 7.9f * schrift / Math.max(100, breite - 32)) + 1;
        int zeilen = Math.max(1, (int) (frei / (18 * schrift)));
        // Aufgaben behalten mindestens die Hälfte des Platzes
        int maxText = Math.max(frei < 80 ? 1 : 2, Math.min(textZeilen, Math.min(7, nAuf == 0 ? zeilen : zeilen / 2)));
        v.setInt(R.id.text, "setMaxLines", maxText);
        v.setTextViewText(R.id.text, text);
        int rest = (int) ((frei - Math.min(maxText, textZeilen) * 18 * schrift - 6) / 34);

        int termine = Math.min(nTer, rest >= 5 ? 2 : rest >= 4 ? 1 : 0);
        for (int i = 0; i < termine; i++, rest--) {
            JSONObject t = ter.optJSONObject(i); if (t == null) continue;
            RemoteViews r = zeile(c, "◷", t.optString("titel"), t.optString("zeit").isEmpty() ? "heute" : t.optString("zeit"), R.color.gold, R.color.gold);
            r.setOnClickPendingIntent(R.id.zeile, oeffnen(c, "/kalender.html"));
            v.addView(R.id.liste, r);
        }
        for (int i = 0; i < nAuf && rest > 0; i++, rest--) {
            JSONObject a = auf.optJSONObject(i); if (a == null) continue;
            String due = a.isNull("due") ? "" : a.optString("due");
            boolean alt = due.length() == 10 && due.compareTo(heute.toString()) < 0;
            RemoteViews r = zeile(c, "○", a.optString("titel"), schmal ? wann(due, heute).replaceAll("^seit (\\d+) Tagen$", "−$1 T.") : wann(due, heute), "Hoch".equals(a.optString("prio")) ? R.color.red : R.color.muted, alt ? R.color.red : R.color.muted);
            String id = a.optString("id"); long g = Daten.gehakt(c, id);
            if (g != 0) {
                r.setTextViewText(R.id.punkt, "✓"); r.setTextColor(R.id.punkt, c.getColor(R.color.gruen)); r.setTextColor(R.id.titel, c.getColor(R.color.muted));
                r.setInt(R.id.titel, "setPaintFlags", Paint.STRIKE_THRU_TEXT_FLAG | Paint.ANTI_ALIAS_FLAG);
                r.setTextViewText(R.id.wann, g == -1 ? "…" : "Rückgängig"); r.setTextColor(R.id.wann, c.getColor(R.color.gold));
            }
            PendingIntent tippen = PendingIntent.getBroadcast(c, 0, new Intent(c, HubWidget.class).setAction(HAKEN).setData(Uri.fromParts("hmhaken", id, null)), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            r.setContentDescription(R.id.punkt, (g != 0 ? "Rückgängig: " : "Abhaken: ") + a.optString("titel"));
            r.setOnClickPendingIntent(R.id.punkt, tippen);
            r.setOnClickPendingIntent(R.id.zeile, g != 0 ? tippen : oeffnen(c, "/aufgaben.html?aufgabe=" + Uri.encode(id)));
            v.addView(R.id.liste, r);
        }
        return v;
    }

    private static RemoteViews zeile(Context c, String punkt, String titel, String wann, int punktFarbe, int wannFarbe) {
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.zeile);
        r.setTextViewText(R.id.punkt, punkt); r.setTextColor(R.id.punkt, c.getColor(punktFarbe));
        r.setTextViewText(R.id.titel, titel);
        r.setTextViewText(R.id.wann, wann); r.setTextColor(R.id.wann, c.getColor(wannFarbe));
        return r;
    }
}
