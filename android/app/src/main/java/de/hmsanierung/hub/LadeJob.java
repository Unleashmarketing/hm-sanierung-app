package de.hmsanierung.hub;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Holt den Überblick, sobald Netz da ist, und zeichnet danach alle Widgets neu. */
public class LadeJob extends JobService {
    static void starten(Context c) {
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(1, new ComponentName(c, LadeJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }
    @Override public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            int r = Daten.laden(this);
            HubWidget.zeichnen(this);
            jobFinished(params, r == Daten.NICHT_ERREICHBAR);
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) { return true; }
}
