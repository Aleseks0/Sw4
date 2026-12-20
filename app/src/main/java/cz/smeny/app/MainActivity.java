package cz.smeny.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

public class MainActivity extends SecureActivity {
    private static final int SAVE_BACKUP = 41;
    private static final int CHOOSE_FILE = 42;
    private static final int IMPORT_BACKUP = 43;
    private static final int IMPORT_LIMIT = 16 * 1024 * 1024;
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingBackup;
    private WebView web;

    private void deliverBackup(String arguments) {
        web.evaluateJavascript("window.receiveNativeBackup(" + arguments + ")", null);
    }

    private void readNativeBackup(Uri uri) {
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException();
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > IMPORT_LIMIT) throw new IOException();
                output.write(buffer, 0, count);
            }
            deliverBackup(JSONObject.quote(output.toString("UTF-8")));
        } catch (Exception error) {
            deliverBackup("null,\"Soubor nelze přečíst nebo přesahuje 16 MB. Stáhněte zálohu do telefonu a vyberte znovu.\"");
        }
    }

    @Override
    public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        web = new WebView(this);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 29) settings.setForceDark(WebSettings.FORCE_DARK_AUTO);
        web.addJavascriptInterface(new BackupBridge(), "SmenyBackup");
        web.addJavascriptInterface(new AssistantBridge(this), "SmenyAssistant");
        web.setWebViewClient(new AssetClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), CHOOSE_FILE);
                    return true;
                } catch (Exception error) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        long version = 0;
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            version = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        } catch (android.content.pm.PackageManager.NameNotFoundException ignored) {
            // The app may still open its bundled assets without a cache version.
        }
        web.loadUrl("https://" + ASSET_HOST + "/index.html?apk=" + version);
    }

    private final class AssetClient extends WebViewClient {
        /**
         * This WebView exposes native bridges, so only the bundled app may be loaded into it.
         * Navigation anywhere else is cancelled; blob URLs created by the app itself are allowed.
         */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if ("https".equals(uri.getScheme()) && ASSET_HOST.equals(uri.getHost())) return false;
            if ("blob".equals(uri.getScheme())
                    && String.valueOf(uri.getSchemeSpecificPart()).startsWith("//" + ASSET_HOST + "/")) return false;
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if ("content".equals(uri.getScheme())) return null;
            if (!ASSET_HOST.equals(uri.getHost())) return missing();
            String path = uri.getPath();
            if (path == null || path.equals("/")) path = "/index.html";
            if (!path.startsWith("/") || path.contains("..")) return missing();
            try {
                String asset = path.substring(1);
                InputStream input = getAssets().open(asset);
                String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(asset));
                if (mime == null) mime = "text/plain";
                String encoding = mime.startsWith("text/") || mime.contains("javascript") ? "UTF-8" : null;
                Map<String, String> headers = new HashMap<>();
                headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
                return new WebResourceResponse(mime, encoding, 200, "OK", headers, input);
            } catch (IOException error) {
                return missing();
            }
        }

        private WebResourceResponse missing() {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    public final class BackupBridge {
        @JavascriptInterface
        public void importBackup() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(intent, IMPORT_BACKUP);
                } catch (Exception error) {
                    deliverBackup("null,\"Nelze otevřít výběr souboru.\"");
                }
            });
        }

        @JavascriptInterface
        public void exportBackup(String json, String name) {
            if (json != null && json.length() <= 4 * 1024 * 1024) {
                chooseDestination(json.getBytes(StandardCharsets.UTF_8), name, "application/json");
            }
        }

        @JavascriptInterface
        public void exportFileBase64(String encoded, String name, String mime) {
            if (encoded == null || encoded.length() > 16 * 1024 * 1024) {
                runOnUiThread(() -> notifyExport(false));
                return;
            }
            byte[] bytes;
            try {
                bytes = Base64.decode(encoded, Base64.DEFAULT);
            } catch (IllegalArgumentException | OutOfMemoryError error) {
                runOnUiThread(() -> notifyExport(false));
                return;
            }
            chooseDestination(bytes, name == null || name.isEmpty() ? "smeny-export" : name,
                    mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
        }

        private void chooseDestination(byte[] bytes, String name, String mime) {
            runOnUiThread(() -> {
                // Android returns a single document result for this request code.
                if (pendingBackup != null) return;
                pendingBackup = bytes;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(mime).putExtra(Intent.EXTRA_TITLE, name == null ? "smeny-zaloha.json" : name);
                try {
                    startActivityForResult(intent, SAVE_BACKUP);
                } catch (Exception error) {
                    pendingBackup = null;
                    notifyExport(false);
                }
            });
        }
    }

    private void notifyExport(boolean success) {
        web.evaluateJavascript("window.onNativeFileSaved && window.onNativeFileSaved(" + success + ")", null);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        if (request == IMPORT_BACKUP) {
            if (result == RESULT_OK && intent != null) readNativeBackup(intent.getData());
            else deliverBackup("null,null");
        } else if (request == CHOOSE_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, intent));
            fileCallback = null;
        } else if (request == SAVE_BACKUP) {
            boolean success = false;
            if (result == RESULT_OK && intent != null && pendingBackup != null) {
                try (OutputStream output = getContentResolver().openOutputStream(intent.getData(), "wt")) {
                    if (output == null) throw new IOException();
                    output.write(pendingBackup);
                    success = true;
                } catch (Exception error) {
                    success = false;
                }
            }
            pendingBackup = null;
            notifyExport(success);
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();if(d){d.close();return true}return false})()", closed -> {
            if ("true".equals(closed)) return;
            if (web.canGoBack()) web.goBack();
            else super.onBackPressed();
        });
    }
}
