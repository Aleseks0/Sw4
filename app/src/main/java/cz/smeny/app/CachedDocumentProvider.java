package cz.smeny.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/** Read-only access to the app's temporary exports via individual URI grants. */
abstract class CachedDocumentProvider extends ContentProvider {
    private final String directory;
    private final Pattern fileNames;

    CachedDocumentProvider(String directory, String fileNames) {
        this.directory = directory;
        this.fileNames = Pattern.compile(fileNames);
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) {
            throw new FileNotFoundException();
        }
        return ParcelFileDescriptor.open(resolve(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    private File resolve(Uri uri) throws FileNotFoundException {
        String name = uri.getLastPathSegment();
        if (name == null || !fileNames.matcher(name).matches()) {
            throw new FileNotFoundException();
        }
        File file = new File(new File(getContext().getCacheDir(), directory), name);
        if (!file.isFile()) {
            throw new FileNotFoundException();
        }
        return file;
    }

    String displayName(Uri uri, File file) {
        return file.getName();
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
        try {
            File file = resolve(uri);
            String[] columns = projection == null
                    ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}
                    : projection;
            MatrixCursor cursor = new MatrixCursor(columns, 1);
            Object[] row = new Object[columns.length];
            for (int i = 0; i < columns.length; i++) {
                if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) {
                    row[i] = displayName(uri, file);
                } else if (OpenableColumns.SIZE.equals(columns[i])) {
                    row[i] = file.length();
                }
            }
            cursor.addRow(row);
            return cursor;
        } catch (FileNotFoundException | IllegalArgumentException ex) {
            return null;
        }
    }

    static File save(File directory, String prefix, String suffix, byte[] content) throws IOException {
        if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory()) {
            throw new IOException("Nelze vytvořit složku dokumentů.");
        }
        File[] entries = directory.listFiles();
        long cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1);
        if (entries != null) {
            for (File entry : entries) {
                if (entry.lastModified() < cutoff) {
                    entry.delete();
                }
            }
        }
        File file = new File(directory, prefix + UUID.randomUUID() + suffix);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(content);
        } catch (IOException ex) {
            file.delete();
            throw ex;
        }
        return file;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri uri, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }
}
