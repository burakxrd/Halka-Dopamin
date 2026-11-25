package app.halka;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// Ekran Suresi (Android): telefonun kendi UsageStatsManager API'si.
// Kullanici "Kullanim erisimi" iznini Ayarlar'dan verir; veri telefondan cikmaz.
@CapacitorPlugin(name = "ScreenTime")
public class ScreenTimePlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasAccess());
        call.resolve(ret);
    }

    // Izin ekrani acilir; kullanici geri donunce web tarafi status'u tekrar sorar
    @PluginMethod
    public void connect(PluginCall call) {
        if (!hasAccess()) openUsageSettings();
        JSObject ret = new JSObject();
        ret.put("granted", hasAccess());
        call.resolve(ret);
    }

    // Bugun (gece yarisindan simdiye) uygulama bazinda on planda kalma suresi
    @PluginMethod
    public void today(PluginCall call) {
        if (!hasAccess()) {
            call.reject("Kullanım erişimi izni yok.", "NO_ACCESS");
            return;
        }
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        long start = cal.getTimeInMillis();
        long end = System.currentTimeMillis();

        Map<String, Long> totals = foregroundTimes(start, end);
        PackageManager pm = getContext().getPackageManager();
        List<Map.Entry<String, Long>> rows = new ArrayList<>(totals.entrySet());
        rows.sort((a, b) -> Long.compare(b.getValue(), a.getValue()));

        long totalMs = 0;
        JSArray apps = new JSArray();
        for (Map.Entry<String, Long> e : rows) {
            String pkg = e.getKey();
            // Yalnizca ana ekranda simgesi olan uygulamalar (sistem arayuzu, klavye vb. sayilmaz)
            if (pm.getLaunchIntentForPackage(pkg) == null) continue;
            totalMs += e.getValue();
            long minutes = e.getValue() / 60000;
            if (minutes < 1) continue;
            JSObject app = new JSObject();
            app.put("id", pkg);
            app.put("name", label(pm, pkg));
            app.put("minutes", minutes);
            apps.put(app);
        }
        JSObject ret = new JSObject();
        ret.put("totalMinutes", totalMs / 60000);
        ret.put("apps", apps);
        call.resolve(ret);
    }

    // Olaylardan hesaplanir (queryUsageStats gun kovalari bazi cihazlarda kayiyor)
    private Map<String, Long> foregroundTimes(long start, long end) {
        UsageStatsManager usm = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
        UsageEvents events = usm.queryEvents(start, end);
        Map<String, Long> openedAt = new HashMap<>();
        Map<String, Long> totals = new HashMap<>();
        UsageEvents.Event ev = new UsageEvents.Event();
        while (events.hasNextEvent()) {
            events.getNextEvent(ev);
            String pkg = ev.getPackageName();
            int type = ev.getEventType();
            if (type == UsageEvents.Event.ACTIVITY_RESUMED) {
                if (!openedAt.containsKey(pkg)) openedAt.put(pkg, ev.getTimeStamp());
            } else if (type == UsageEvents.Event.ACTIVITY_PAUSED || type == UsageEvents.Event.ACTIVITY_STOPPED) {
                Long from = openedAt.remove(pkg);
                if (from != null) add(totals, pkg, ev.getTimeStamp() - from);
            } else if (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE) {
                // Ekran kapandi: acik kalan her sey burada biter
                for (Map.Entry<String, Long> o : openedAt.entrySet()) add(totals, o.getKey(), ev.getTimeStamp() - o.getValue());
                openedAt.clear();
            }
        }
        // Hala on planda olan uygulama (genelde Halka'nin kendisi)
        for (Map.Entry<String, Long> o : openedAt.entrySet()) add(totals, o.getKey(), end - o.getValue());
        return totals;
    }

    private static void add(Map<String, Long> totals, String pkg, long ms) {
        if (ms <= 0) return;
        Long prev = totals.get(pkg);
        totals.put(pkg, (prev == null ? 0 : prev) + ms);
    }

    private static String label(PackageManager pm, String pkg) {
        try {
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            return pm.getApplicationLabel(info).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return pkg;
        }
    }

    private boolean hasAccess() {
        Context ctx = getContext();
        AppOpsManager ops = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName())
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        if (mode == AppOpsManager.MODE_DEFAULT) {
            return ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED;
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    // Once dogrudan Halka'nin satirini acmayi dener; desteklemeyen cihazlarda (bazi Xiaomi'ler) genel listeye duser
    private void openUsageSettings() {
        Intent direct = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(direct);
        } catch (Exception e) {
            Intent list = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(list);
        }
    }
}
