package cz.smeny.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import android.widget.RemoteViews;
import cz.smeny.vyvoj.R;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public final class ShiftWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (!AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(intent.getAction())) refresh(context);
    }

    private static JSONObject nextShift(JSONObject schedule, long now) {
        JSONArray upcoming = schedule.optJSONArray("upcoming");
        if (upcoming == null) return schedule.optJSONObject("next");
        for (int index = 0; index < upcoming.length(); index++) {
            JSONObject shift = upcoming.optJSONObject(index);
            if (shift != null && shift.optLong("end") > now) return shift;
        }
        return null;
    }

    static void refresh(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, ShiftWidget.class));
            if (ids.length == 0) return;
            JSONObject data = AssistantRuntime.data(context);
            long now = System.currentTimeMillis();
            JSONObject next = nextShift(data, now);
            String title;
            String time = "";
            if (next == null || next.optLong("end") <= now) {
                title = data.has("summary") ? "Žádná další směna v evidenci" : "Otevřete Směny pro načtení rozpisu";
            } else {
                title = next.optString("label", "Nejbližší směna");
                long minutes = (long) Math.ceil((next.optLong("start") - now) / 60000.0);
                time = minutes > 0 ? "Za " + minutes / 60 + " h " + minutes % 60 + " min" : "Právě probíhá";
                long departure = next.optLong("departure");
                if (departure > 0) {
                    time += " · Vyrazit v " + new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(departure));
                }
            }
            String month = new SimpleDateFormat("yyyy-MM", Locale.US).format(new Date(now));
            String summary = data.optString("summary", "");
            JSONObject monthly = data.optJSONObject("summaryByMonth");
            if (monthly != null) summary = monthly.optString(month, summary);
            if (!summary.startsWith(month)) summary = "Nový měsíc — otevřete aplikaci";

            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.shift_widget);
            views.setTextViewText(R.id.widget_title, title);
            views.setTextViewText(R.id.widget_time, time);
            views.setTextViewText(R.id.widget_summary, summary);
            views.setOnClickPendingIntent(R.id.widget_root, AssistantRuntime.launch(context));
            manager.updateAppWidget(ids, views);
        } catch (Exception error) {
            Log.e("Smeny", "Widget update failed", error);
        }
    }
}
