package cz.smeny.app;

import android.Manifest;
import android.appwidget.AppWidgetManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import java.io.IOException;

public final class AssistantBridge {
    private final MainActivity activity;

    AssistantBridge(MainActivity activity) {
        this.activity = activity;
        AssistantRuntime.restore(activity);
    }

    @JavascriptInterface
    public void sync(String json) {
        AssistantRuntime.sync(activity, json);
    }

    @JavascriptInterface
    public void requestNotifications() {
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 78);
            }
        });
    }

    @JavascriptInterface
    public void pinWidget() {
        activity.runOnUiThread(() -> {
            AppWidgetManager manager = AppWidgetManager.getInstance(activity);
            if (manager.isRequestPinAppWidgetSupported() && manager.requestPinAppWidget(
                    new ComponentName(activity, ShiftWidget.class), null, null)) return;
            Toast.makeText(activity, "Podržte prst na ploše → Widgety → Směny nové", Toast.LENGTH_LONG).show();
        });
    }

    @JavascriptInterface
    public void shareText(String text) {
        activity.runOnUiThread(() -> {
            Intent intent = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            activity.startActivity(Intent.createChooser(intent, "Sdílet žádost"));
        });
    }

    @JavascriptInterface
    public void setRequestRecipient(String email) {
        activity.getPreferences(Context.MODE_PRIVATE).edit().putString("requestRecipient", email).apply();
    }

    @JavascriptInterface
    public void shareRequestPDF(String pdf) throws IOException {
        RequestDocuments.deliver(activity, pdf, false);
    }

    @JavascriptInterface
    public void printRequestPDF(String pdf) throws IOException {
        RequestDocuments.deliver(activity, pdf, true);
    }

    @JavascriptInterface
    public void deliverAttachment(String data, String name, String mime, boolean share) {
        AttachmentDocuments.deliver(activity, data, name, mime, share);
    }

    @JavascriptInterface
    public void copyText(String text) {
        activity.getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Žádost", text));
    }

    @JavascriptInterface
    public String securityStatus() {
        return activity.securityStatus();
    }

    @JavascriptInterface
    public void setAppLock(boolean enabled) {
        activity.changeLock(enabled);
    }

    @JavascriptInterface
    public void chooseBackupFolder() {
        AutoBackup.choose(activity);
    }

    @JavascriptInterface
    public void syncBackup(String json) {
        AutoBackup.sync(activity, json);
    }

    @JavascriptInterface
    public String backupStatus() {
        return AutoBackup.status(activity);
    }

    @JavascriptInterface
    public void setAutoBackup(boolean enabled, int keep) {
        AutoBackup.configure(activity, enabled, keep);
    }

    @JavascriptInterface
    public void runAutoBackup() {
        AutoBackup.start(activity.getApplicationContext());
    }
}
