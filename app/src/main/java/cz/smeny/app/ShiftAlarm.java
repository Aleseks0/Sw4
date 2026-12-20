package cz.smeny.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;

public final class ShiftAlarm extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            if (!AssistantRuntime.REMINDER.equals(intent.getAction())) {
                AssistantRuntime.restore(context);
                return;
            }
            JSONObject event = new JSONObject(intent.getStringExtra("event"));
            JSONArray scheduled = AssistantRuntime.data(context).optJSONArray("events");
            if (scheduled != null) {
                for (int index = 0; index < scheduled.length(); index++) {
                    JSONObject candidate = scheduled.optJSONObject(index);
                    if (candidate != null && candidate.toString().equals(event.toString())) {
                        AssistantRuntime.notifyShift(context, event);
                        break;
                    }
                }
            }
            ShiftWidget.refresh(context);
        } catch (Exception error) {
            Log.e("Smeny", "Reminder failed", error);
        }
    }
}
