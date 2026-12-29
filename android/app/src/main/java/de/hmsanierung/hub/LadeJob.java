package de.hmsanierung.hub;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;

/** Schickt abgehakte Aufgaben und holt den Überblick, sobald Netz da ist, und zeichnet danach alle Widgets neu. */
public class LadeJob extends JobService {
    static void starten(Context c) {
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(1, new ComponentName(c, LadeJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }
    /** Ohne Wartezeit, wenn jemand gerade auf das Widget schaut (ab Android 12, sonst normal) */
    static void sofort(Context c) {
        if (Build.VERSION.SDK_INT >= 31) {
            JobInfo i = new JobInfo.Builder(3, new ComponentName(c, LadeJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setExpedited(true).build();
            if (c.getSystemService(JobScheduler.class).schedule(i) == JobScheduler.RESULT_SUCCESS) return;
        }
        starten(c);
    }
    /** Sicherheitsnetz: läuft auch, wenn Android die App während der Bedenkzeit beendet */
    static void spaeter(Context c) {
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(2, new ComponentName(c, LadeJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setMinimumLatency(Daten.BEDENKZEIT + 10000).build());
    }
    @Override public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            boolean gesendet = Daten.senden(this);
            int r = Daten.laden(this);
            HubWidget.zeichnen(this);
            jobFinished(params, !gesendet || r == Daten.NICHT_ERREICHBAR);
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) { return true; }
}
