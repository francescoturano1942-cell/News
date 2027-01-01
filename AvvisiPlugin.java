package it.victory.newsrealtime;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name = "Avvisi", permissions = @Permission(alias = "notifiche", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class AvvisiPlugin extends Plugin {

    static final String LAVORO = "ultimora";

    private boolean permesse() {
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        return Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled();
    }

    private void rispondi(PluginCall call) {
        boolean accesi = getContext().getSharedPreferences("avvisi", Context.MODE_PRIVATE).getBoolean("accesi", false);
        JSObject r = new JSObject();
        r.put("accesi", accesi && permesse());
        r.put("permesse", permesse());
        call.resolve(r);
    }

    @PluginMethod
    public void stato(PluginCall call) {
        rispondi(call);
    }

    @PluginMethod
    public void accendi(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifiche") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifiche", call, "dopoPermesso");
        } else {
            avvia(call);
        }
    }

    @PermissionCallback
    private void dopoPermesso(PluginCall call) {
        avvia(call);
    }

    private void avvia(PluginCall call) {
        if (permesse()) {
            Context c = getContext();
            c.getSharedPreferences("avvisi", Context.MODE_PRIVATE).edit().putBoolean("accesi", true).apply();
            PeriodicWorkRequest giro = new PeriodicWorkRequest.Builder(ControlloUltimora.class, 15, TimeUnit.MINUTES)
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build();
            WorkManager.getInstance(c).enqueueUniquePeriodicWork(LAVORO, ExistingPeriodicWorkPolicy.KEEP, giro);
            ControlloUltimora.mostra(c, 1, "Avvisi accesi", "Ti avverto qui quando esce un'ultim'ora.", false);
        }
        rispondi(call);
    }

    @PluginMethod
    public void spegni(PluginCall call) {
        getContext().getSharedPreferences("avvisi", Context.MODE_PRIVATE).edit().putBoolean("accesi", false).apply();
        WorkManager.getInstance(getContext()).cancelUniqueWork(LAVORO);
        rispondi(call);
    }

    @PluginMethod
    public void impostazioni(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }
}
