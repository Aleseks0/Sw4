package cz.smeny.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.pdf.PdfDocument;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.util.Base64;
import android.widget.Toast;

import java.io.File;
import java.io.IOException;

public final class RequestDocuments extends CachedDocumentProvider {
    private static final String DIRECTORY = "requests";
    private static final int MAX_ENCODED_LENGTH = 14 * 1024 * 1024;

    public RequestDocuments() {
        super(DIRECTORY, "zadost-[0-9a-f-]+\\.pdf");
    }

    @Override
    public String getType(Uri uri) {
        return "application/pdf";
    }

    public static void deliver(Activity activity, String encoded, boolean print) {
        try {
            if (encoded == null || encoded.length() > MAX_ENCODED_LENGTH) {
                throw new IOException("Dokument je příliš velký.");
            }
            byte[] data = Base64.decode(encoded, Base64.DEFAULT);
            if (data.length < 5 || data[0] != '%' || data[1] != 'P' || data[2] != 'D'
                    || data[3] != 'F' || data[4] != '-') {
                throw new IOException("Neplatný PDF dokument.");
            }
            File file = save(new File(activity.getCacheDir(), DIRECTORY), "zadost-", ".pdf", data);
            PrintAttributes.MediaSize media;
            try (PdfRenderer renderer = openPdf(file); PdfRenderer.Page page = renderer.openPage(0)) {
                media = page.getWidth() > 600 ? PrintAttributes.MediaSize.ISO_A4 : PrintAttributes.MediaSize.ISO_A6;
            }
            activity.runOnUiThread(() -> {
                try {
                    if (print) {
                        PrintManager manager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                        PrintAttributes attributes = new PrintAttributes.Builder()
                                .setMediaSize(media.asLandscape())
                                .setMinMargins(PrintAttributes.Margins.NO_MARGINS).build();
                        manager.print("Žádost – Směny", new RequestPrintAdapter(file), attributes);
                    } else {
                        share(activity, file);
                    }
                } catch (Exception ex) {
                    Toast.makeText(activity, "Dokument nelze předat ke sdílení nebo tisku.", Toast.LENGTH_LONG).show();
                }
            });
        } catch (Exception ex) {
            activity.runOnUiThread(() -> Toast.makeText(activity, "PDF dokument nelze připravit.", Toast.LENGTH_LONG).show());
        }
    }

    private static void share(Activity activity, File file) {
        Uri uri = new Uri.Builder().scheme("content").authority(activity.getPackageName() + ".requests")
                .appendPath(file.getName()).build();
        String recipient = activity.getPreferences(Context.MODE_PRIVATE).getString("requestRecipient", "");
        Intent intent = new Intent(Intent.ACTION_SEND).setType("application/pdf")
                .putExtra(Intent.EXTRA_EMAIL, new String[]{recipient})
                .putExtra(Intent.EXTRA_SUBJECT, "Žádost o volno – Směny")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.setClipData(ClipData.newRawUri("Žádost", uri));
        activity.startActivity(Intent.createChooser(intent, "Sdílet žádost PDF"));
    }

    private static PdfRenderer openPdf(File file) throws IOException {
        ParcelFileDescriptor fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
        try {
            return new PdfRenderer(fd);
        } catch (IOException | RuntimeException ex) {
            fd.close();
            throw ex;
        }
    }

    private static final class RequestPrintAdapter extends PrintDocumentAdapter {
        private final File file;

        RequestPrintAdapter(File file) {
            this.file = file;
        }

        @Override
        public void onLayout(PrintAttributes oldAttrs, PrintAttributes newAttrs, CancellationSignal signal,
                             LayoutResultCallback callback, Bundle extras) {
            if (signal.isCanceled()) {
                callback.onLayoutCancelled();
                return;
            }
            try (PdfRenderer pdf = openPdf(file)) {
                PrintDocumentInfo info = new PrintDocumentInfo.Builder(file.getName())
                        .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                        .setPageCount(pdf.getPageCount()).build();
                callback.onLayoutFinished(info, true);
            } catch (Exception ex) {
                callback.onLayoutFailed("PDF nelze načíst.");
            }
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal signal,
                            WriteResultCallback callback) {
            PdfDocument result = new PdfDocument();
            try (PdfRenderer pdf = openPdf(file);
                 ParcelFileDescriptor.AutoCloseOutputStream out = new ParcelFileDescriptor.AutoCloseOutputStream(destination)) {
                for (int i = 0; i < pdf.getPageCount(); i++) {
                    if (signal.isCanceled()) {
                        callback.onWriteCancelled();
                        return;
                    }
                    if (isSelected(pages, i)) {
                        try (PdfRenderer.Page page = pdf.openPage(i)) {
                            drawPage(result, page, i + 1);
                        }
                    }
                }
                if (signal.isCanceled()) {
                    callback.onWriteCancelled();
                    return;
                }
                result.writeTo(out);
                out.flush();
            } catch (Exception ex) {
                callback.onWriteFailed("PDF nelze vytisknout.");
                return;
            } finally {
                result.close();
            }
            callback.onWriteFinished(pages);
        }

        private static boolean isSelected(PageRange[] ranges, int index) {
            for (PageRange range : ranges) {
                if (range.getStart() <= index && index <= range.getEnd()) return true;
            }
            return false;
        }

        private static void drawPage(PdfDocument result, PdfRenderer.Page source, int number) {
            int width = source.getWidth();
            int height = source.getHeight();
            Bitmap bitmap = Bitmap.createBitmap(width * 2, height * 2, Bitmap.Config.ARGB_8888);
            try {
                bitmap.eraseColor(Color.WHITE);
                source.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT);
                PdfDocument.Page page = result.startPage(new PdfDocument.PageInfo.Builder(width, height, number).create());
                try {
                    Rect bounds = new Rect(0, 0, width, height);
                    page.getCanvas().drawBitmap(bitmap, null, bounds, new Paint(Paint.FILTER_BITMAP_FLAG));
                } finally {
                    result.finishPage(page);
                }
            } finally {
                bitmap.recycle();
            }
        }
    }
}
