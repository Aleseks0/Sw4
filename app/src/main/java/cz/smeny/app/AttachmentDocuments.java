package cz.smeny.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.widget.Toast;

import java.io.File;
import java.io.IOException;

public final class AttachmentDocuments extends CachedDocumentProvider {
    private static final String DIRECTORY = "attachments";
    private static final int MAX_BYTES = 256 * 1024;
    private static final int MAX_ENCODED_LENGTH = 350_000;
    private static final int MAX_NAME_LENGTH = 120;

    public AttachmentDocuments() {
        super(DIRECTORY, "doc-[0-9a-f-]+\\.(pdf|jpg|png|webp)");
    }

    @Override
    public String getType(Uri uri) {
        String name = uri.getLastPathSegment();
        if (name != null) {
            for (Format format : Format.values()) {
                if (name.endsWith(format.suffix)) {
                    return format.mime;
                }
            }
        }
        return null;
    }

    @Override
    String displayName(Uri uri, File file) {
        String name = uri.getQueryParameter("name");
        return name == null || name.length() > MAX_NAME_LENGTH ? file.getName() : name;
    }

    private enum Format {
        PDF("application/pdf", ".pdf"),
        JPEG("image/jpeg", ".jpg"),
        PNG("image/png", ".png"),
        WEBP("image/webp", ".webp");

        final String mime;
        final String suffix;

        Format(String mime, String suffix) {
            this.mime = mime;
            this.suffix = suffix;
        }
    }

    private static boolean matches(byte[] bytes, int offset, int... signature) {
        if (bytes.length < offset + signature.length) {
            return false;
        }
        for (int i = 0; i < signature.length; i++) {
            if ((bytes[offset + i] & 0xff) != signature[i]) {
                return false;
            }
        }
        return true;
    }

    private static Format detectFormat(byte[] bytes) {
        if (matches(bytes, 0, '%', 'P', 'D', 'F', '-')) return Format.PDF;
        if (matches(bytes, 0, 0xff, 0xd8, 0xff)) return Format.JPEG;
        if (matches(bytes, 0, 0x89, 'P', 'N', 'G', 13, 10, 26, 10)) return Format.PNG;
        if (matches(bytes, 0, 'R', 'I', 'F', 'F') && matches(bytes, 8, 'W', 'E', 'B', 'P')) {
            return Format.WEBP;
        }
        return null;
    }

    public static void deliver(Activity activity, String encoded, String name, String mime, boolean share) {
        try {
            if (encoded == null || encoded.length() > MAX_ENCODED_LENGTH) throw new IOException();
            byte[] data = Base64.decode(encoded, Base64.DEFAULT);
            Format format = detectFormat(data);
            if (data.length > MAX_BYTES || format == null || !format.mime.equals(mime)) {
                throw new IOException();
            }
            File file = save(new File(activity.getCacheDir(), DIRECTORY), "doc-", format.suffix, data);
            String label = name == null ? file.getName() : name.replaceAll("[\\\\/\\x00-\\x1f]", "_");
            if (label.length() > MAX_NAME_LENGTH) label = label.substring(0, MAX_NAME_LENGTH);
            Uri uri = new Uri.Builder().scheme("content")
                    .authority(activity.getPackageName() + ".attachments")
                    .appendPath(file.getName()).appendQueryParameter("name", label).build();
            activity.runOnUiThread(() -> open(activity, uri, mime, share));
        } catch (Exception ex) {
            activity.runOnUiThread(() -> Toast.makeText(activity, "Přílohu nelze připravit.", Toast.LENGTH_LONG).show());
        }
    }

    private static void open(Activity activity, Uri uri, String mime, boolean share) {
        try {
            Intent intent;
            if (share) {
                intent = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri);
            } else {
                intent = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime);
            }
            intent.setClipData(ClipData.newRawUri("Příloha", uri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(Intent.createChooser(intent, share ? "Sdílet přílohu" : "Otevřít přílohu"));
        } catch (Exception ex) {
            Toast.makeText(activity, "Pro tento dokument není dostupná aplikace. Uložte si jeho kopii.", Toast.LENGTH_LONG).show();
        }
    }
}
