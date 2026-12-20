package cz.smeny.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class AutoBackupReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!AutoBackup.prefs(context).getBoolean("enabled", false)) return;
        PendingResult result = goAsync();
        new Thread(() -> {
            try {
                AutoBackup.save(context);
            } finally {
                result.finish();
            }
        }, "smeny-auto-backup").start();
    }
}
