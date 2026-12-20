package cz.smeny.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class AssistantRuntime {
    static final String REMINDER = "cz.smeny.REMINDER";
    private static final String CHANNEL = "shift-reminders";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    private AssistantRuntime() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("shift-assistant", Context.MODE_PRIVATE);
    }

    static JSONObject data(Context context) {
        try {
            return new JSONObject(prefs(context).getString("data", "{}"));
        } catch (JSONException error) {
            return new JSONObject();
        }
    }

    private static PendingIntent alarm(Context context, int index, JSONObject event) {
        Intent intent = new Intent(context, ShiftAlarm.class).setAction(REMINDER);
        if (event != null) intent.putExtra("event", event.toString());
        return PendingIntent.getBroadcast(context, 1000 + index, intent, FLAGS);
    }

    static synchronized void sync(Context context, String json) {
        if (json == null || json.length() > 250000) return;
        try {
            JSONObject next = new JSONObject(json);
            JSONArray previous = data(context).optJSONArray("events");
            AlarmManager alarms = context.getSystemService(AlarmManager.class);
            if (previous != null) {
                for (int index = 0; index < previous.length(); index++) {
                    alarms.cancel(alarm(context, index, null));
                }
            }
            prefs(context).edit().putString("data", next.toString()).apply();
            restore(context);
        } catch (Exception error) {
            Log.e("Smeny", "Assistant sync failed", error);
        }
    }

    static synchronized void restore(Context context) {
        JSONObject data = data(context);
        context.getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL, "Upozornění před směnou", NotificationManager.IMPORTANCE_DEFAULT));
        JSONArray events = data.optJSONArray("events");
        if (data.optBoolean("enabled") && events != null) {
            AlarmManager alarms = context.getSystemService(AlarmManager.class);
            for (int index = 0; index < Math.min(60, events.length()); index++) {
                JSONObject event = events.optJSONObject(index);
                if (event == null) continue;
                long at = event.optLong("at");
                if (at > System.currentTimeMillis()) {
                    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(context, index, event));
                }
            }
        }
        ShiftWidget.refresh(context);
        AutoBackup.schedule(context);
    }

    static PendingIntent launch(Context context) {
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        return PendingIntent.getActivity(context, 0, launch, FLAGS);
    }

    static void notifyShift(Context context, JSONObject event) {
        if (!data(context).optBoolean("enabled")) return;
        long startsAt = event.optLong("start");
        if (startsAt < System.currentTimeMillis()) return;
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        Notification notification = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(event.optString("title", "Směna")).setContentText(event.optString("text"))
                .setContentIntent(launch(context)).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true).setShowWhen(true).setWhen(startsAt).build();
        context.getSystemService(NotificationManager.class).notify((int) (event.optLong("at") / 60000), notification);
    }

    private static final int BACKUP_WARNING_ID = 79001;

    static void notifyBackupFailure(Context context) {
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(
                new NotificationChannel(CHANNEL, "Upozornění před směnou", NotificationManager.IMPORTANCE_DEFAULT));
        manager.notify(BACKUP_WARNING_ID, new Notification.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_notify_error)
                .setContentTitle("Automatická záloha selhává")
                .setContentText("Poslední úspěšná záloha je starší než 3 dny. Zkontrolujte složku pro zálohy.")
                .setContentIntent(launch(context)).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true).build());
    }

    static void clearBackupWarning(Context context) {
        context.getSystemService(NotificationManager.class).cancel(BACKUP_WARNING_ID);
    }
}
