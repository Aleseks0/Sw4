package cz.smeny.app;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class AutoBackup {
    static final int FOLDER_REQUEST = 79;
    private static final int SNAPSHOT_LIMIT = 16 * 1024 * 1024;
    private static final long DAY_MS = 86400000L;
    private static final long HOUR_MS = 3600000L;
    private static final long WARN_AFTER_MS = 3 * DAY_MS;

    /** Retry delay: 1 h, 2 h, 4 h, 8 h, 16 h, then once a day. A success returns to daily. */
    static long delayAfterFailures(int failures) {
        if (failures <= 0) return DAY_MS;
        return Math.min(DAY_MS, HOUR_MS << Math.min(failures - 1, 5));
    }

    private AutoBackup() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("auto-backup", Context.MODE_PRIVATE);
    }

    private static File snapshot(Context context) {
        return new File(context.getFilesDir(), "auto-backup-snapshot.json");
    }

    static synchronized void sync(Context context, String json) {
        File temp = new File(context.getFilesDir(), "auto-backup-snapshot.tmp");
        try {
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > SNAPSHOT_LIMIT) throw new IOException("Záloha překračuje 16 MB.");
            JSONObject data = new JSONObject(json);
            if (data.optJSONArray("shifts") == null || data.optJSONObject("settings") == null) {
                throw new IOException("Neplatná data zálohy.");
            }
            try (FileOutputStream output = new FileOutputStream(temp)) {
                output.write(bytes);
                output.getFD().sync();
            }
            if (!temp.renameTo(snapshot(context))) throw new IOException("Nelze uložit podklad zálohy.");
            prefs(context).edit().putBoolean("snapshotValid", true).apply();
        } catch (Exception error) {
            temp.delete();
            prefs(context).edit().putBoolean("snapshotValid", false).apply();
            record(context, "Chyba přípravy zálohy: " + error.getMessage());
        }
    }

    static void choose(Activity activity) {
        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                intent.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
                        | Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                activity.startActivityForResult(intent, FOLDER_REQUEST);
            } catch (Exception error) {
                record(activity, "Výběr složky není dostupný.");
            }
        });
    }

    private static Uri treeRoot(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    static synchronized void acceptFolder(Context context, Intent intent) {
        Uri folder = intent.getData();
        if (folder == null) return;
        try {
            if ((intent.getFlags() & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == 0) {
                throw new IOException("Složka neumožňuje zápis.");
            }
            int grants = Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            if ((intent.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0) {
                grants |= Intent.FLAG_GRANT_READ_URI_PERMISSION;
            }
            context.getContentResolver().takePersistableUriPermission(folder, grants);
            SharedPreferences preferences = prefs(context);
            // Read the previous folder before the editor changes it. Copies recorded for another
            // folder cannot be rotated here, so the list starts again for a different folder.
            boolean sameFolder = folder.toString().equals(preferences.getString("folder", ""));
            SharedPreferences.Editor editor = preferences.edit().putString("folder", folder.toString());
            if (!sameFolder) editor.putString("copies", "[]");
            String label = "Vybraná složka";
            try (Cursor rows = context.getContentResolver().query(treeRoot(folder),
                    new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (rows != null && rows.moveToFirst()) label = rows.getString(0);
            } catch (Exception ignored) {
                // Some document providers do not supply a display name for a tree.
            }
            editor.putString("folderLabel", label).apply();
            record(context, "Složka vybrána. Starší kopie v předchozí složce zůstávají zachované.");
            schedule(context);
        } catch (Exception error) {
            record(context, "Složku nelze použít: " + error.getMessage());
        }
    }

    static void configure(Context context, boolean enabled, int keep) {
        if (keep != 3 && keep != 10) keep = 5;
        if (enabled && prefs(context).getString("folder", "").isEmpty()) {
            record(context, "Nejprve vyberte složku pro zálohy.");
            return;
        }
        prefs(context).edit().putBoolean("enabled", enabled).putInt("keep", keep).apply();
        record(context, enabled ? "Automatické zálohy zapnuté." : "Automatické zálohy vypnuté.");
        schedule(context);
    }

    static void schedule(Context context) {
        PendingIntent pending = PendingIntent.getBroadcast(context, 790,
                new Intent(context, AutoBackupReceiver.class).setAction("cz.smeny.AUTO_BACKUP"),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        alarms.cancel(pending);
        SharedPreferences preferences = prefs(context);
        if (!preferences.getBoolean("enabled", false) || preferences.getString("folder", "").isEmpty()) return;
        long delay = delayAfterFailures(preferences.getInt("failures", 0));
        long due = Math.max(System.currentTimeMillis() + 60000, preferences.getLong("lastAttempt", 0L) + delay);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, pending);
    }

    static void start(Context context) {
        new Thread(() -> save(context), "smeny-backup").start();
    }

    private static JSONObject readSnapshot(Context context) throws IOException, JSONException {
        try (FileInputStream input = new FileInputStream(snapshot(context))) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                if (bytes.size() + count > SNAPSHOT_LIMIT) throw new IOException("Záloha je příliš velká.");
                bytes.write(buffer, 0, count);
            }
            return new JSONObject(bytes.toString("UTF-8"));
        }
    }

    static synchronized void save(Context context) {
        SharedPreferences preferences = prefs(context);
        Uri document = null;
        boolean written = false;
        try {
            preferences.edit().putLong("lastAttempt", System.currentTimeMillis()).apply();
            String folder = preferences.getString("folder", "");
            if (folder.isEmpty()) throw new IOException("Nejprve vyberte složku.");
            if (!preferences.getBoolean("snapshotValid", false)) {
                throw new IOException("Chybí platný podklad. Otevřete aplikaci a zkuste to znovu.");
            }
            JSONObject data = readSnapshot(context);
            Date now = new Date();
            SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));
            data.put("format", "cz.smeny.backup");
            data.put("exportedAt", iso.format(now));
            String name = "smeny-auto-" + new SimpleDateFormat("yyyy-MM-dd-HHmmss-SSS", Locale.US).format(now) + ".json";
            document = DocumentsContract.createDocument(context.getContentResolver(), treeRoot(Uri.parse(folder)),
                    "application/json", name);
            if (document == null) throw new IOException("Nelze vytvořit soubor ve složce.");
            try (OutputStream output = context.getContentResolver().openOutputStream(document, "wt")) {
                if (output == null) throw new IOException("Nelze otevřít soubor k zápisu.");
                output.write(data.toString().getBytes(StandardCharsets.UTF_8));
                output.flush();
            }
            written = true;
            JSONArray copies = new JSONArray(preferences.getString("copies", "[]")).put(document.toString());
            int keep = preferences.getInt("keep", 5);
            JSONArray retained = new JSONArray();
            boolean deletionFailed = false;
            for (int index = 0; index < copies.length(); index++) {
                String location = copies.getString(index);
                if (index < copies.length() - keep) {
                    if (deleteDocument(context, Uri.parse(location))) continue;
                    deletionFailed = true;
                }
                retained.put(location);
            }
            preferences.edit().putString("copies", retained.toString()).putLong("lastSuccess", now.getTime())
                    .putInt("failures", 0).putLong("firstFailure", 0L).apply();
            AssistantRuntime.clearBackupWarning(context);
            record(context, "Záloha uložena: " + name + (deletionFailed ? ". Některé starší kopie nelze smazat." : ""));
        } catch (Exception error) {
            if (document != null && !written) deleteDocument(context, document);
            record(context, "Záloha se nezdařila: " + error.getMessage());
            preferences.edit().putInt("failures", Math.min(preferences.getInt("failures", 0) + 1, 100)).apply();
            long now = System.currentTimeMillis();
            long reference = preferences.getLong("lastSuccess", 0L);
            if (reference == 0L) {
                reference = preferences.getLong("firstFailure", 0L);
                if (reference == 0L) {
                    reference = now;
                    preferences.edit().putLong("firstFailure", now).apply();
                }
            }
            if (now - reference > WARN_AFTER_MS) AssistantRuntime.notifyBackupFailure(context);
        } finally {
            schedule(context);
        }
    }

    private static boolean deleteDocument(Context context, Uri uri) {
        try {
            return DocumentsContract.deleteDocument(context.getContentResolver(), uri);
        } catch (Exception error) {
            return false;
        }
    }

    static synchronized void record(Context context, String message) {
        try {
            SharedPreferences preferences = prefs(context);
            JSONArray previous = new JSONArray(preferences.getString("history", "[]"));
            JSONArray history = new JSONArray();
            for (int index = Math.max(0, previous.length() - 11); index < previous.length(); index++) {
                history.put(previous.get(index));
            }
            history.put(new JSONObject().put("at", System.currentTimeMillis()).put("message", message));
            preferences.edit().putString("history", history.toString()).putString("lastResult", message).apply();
        } catch (JSONException error) {
            Log.e("Smeny", "Backup status failed", error);
        }
    }

    static String status(Context context) {
        SharedPreferences preferences = prefs(context);
        JSONObject status = new JSONObject();
        try {
            status.put("enabled", preferences.getBoolean("enabled", false));
            status.put("keep", preferences.getInt("keep", 5));
            String label = preferences.getString("folder", "").isEmpty() ? "" : "Vybraná složka";
            status.put("folder", preferences.getString("folderLabel", label));
            status.put("lastResult", preferences.getString("lastResult", ""));
            status.put("lastSuccess", preferences.getLong("lastSuccess", 0L));
            status.put("history", new JSONArray(preferences.getString("history", "[]")));
        } catch (JSONException error) {
            Log.w("Smeny", "Backup history unreadable", error);
        }
        return status.toString();
    }
}
