package de.hmsanierung.hub;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

import org.json.JSONObject;

/** Einrichten: mit dem Hub verbinden und das Widget auf den Startbildschirm legen. */
public class MainActivity extends Activity {
    private TextView status;
    private Button haupt, zweit, dritt;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.main);
        status = findViewById(R.id.status); haupt = findViewById(R.id.haupt); zweit = findViewById(R.id.zweit); dritt = findViewById(R.id.dritt);
        if (b == null) link(getIntent());
        zeigen(null);
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); link(i); }

    private void link(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u != null && "hmhub".equals(u.getScheme())) { String k = u.getQueryParameter("key"); i.setData(null); verbinden(k); }
    }

    void verbinden(String key) {
        key = key == null ? "" : key.trim();
        if (!Daten.gueltigeForm(key)) { zeigen("Das war kein gültiger Code. Bitte im Hub noch einmal auf „Verbinden“ tippen."); return; }
        Daten.verbinden(this, key);
        zeigen("Verbindung wird geprüft …");
        new Thread(() -> {
            int r = Daten.laden(this);
            HubWidget.zeichnen(this);
            runOnUiThread(() -> zeigen(r == Daten.NICHT_ERREICHBAR ? "Der Hub ist gerade nicht erreichbar. Das Widget versucht es von selbst weiter." : null));
            if (r == Daten.NICHT_ERREICHBAR) LadeJob.starten(this);
        }).start();
    }

    private void zeigen(String meldung) {
        boolean da = !Daten.schluessel(this).isEmpty() && !Daten.ungueltig(this);
        JSONObject d = Daten.letzter(this);
        if (meldung != null) status.setText(meldung);
        else if (!da) status.setText(Daten.ungueltig(this) ? "Der Zugang gilt nicht mehr. Bitte neu verbinden." : "Tippe auf „Mit dem Hub verbinden“ und dort im Schritt 2 auf „Verbinden“.");
        else status.setText("Verbunden" + (d == null ? "." : " als " + d.optString("name") + ". Jetzt fehlt nur noch das Widget auf dem Startbildschirm."));
        AppWidgetManager m = AppWidgetManager.getInstance(this);
        haupt.setText(da ? "Widget auf den Startbildschirm legen" : "Mit dem Hub verbinden");
        haupt.setOnClickListener(x -> {
            if (!da) { hub("/widget.html"); return; }
            if (!m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new ComponentName(this, HubWidget.class), null, null))
                status.setText("Lange auf eine freie Stelle des Startbildschirms drücken, „Widgets“ wählen und „HM Hub Widget“ suchen.");
        });
        zweit.setText(da ? "HM Hub öffnen" : "Code aus der Zwischenablage einfügen");
        zweit.setOnClickListener(x -> { if (da) hub("/"); else einfuegen(); });
        dritt.setVisibility(da ? View.VISIBLE : View.GONE);
        dritt.setText("Verbindung trennen");
        dritt.setOnClickListener(x -> { Daten.trennen(this); HubWidget.zeichnen(this); zeigen(null); });
    }
    private void einfuegen() {
        ClipData c = getSystemService(ClipboardManager.class).getPrimaryClip();
        verbinden(c == null || c.getItemCount() == 0 ? "" : String.valueOf(c.getItemAt(0).coerceToText(this)));
    }
    private void hub(String pfad) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Daten.HUB + pfad))); }
        catch (Exception e) { status.setText("Bitte im Browser öffnen: " + Daten.HUB + pfad); }
    }
}
