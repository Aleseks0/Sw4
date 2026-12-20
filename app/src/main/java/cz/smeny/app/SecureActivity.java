package cz.smeny.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.Toast;
import cz.smeny.vyvoj.R;
import org.json.JSONException;
import org.json.JSONObject;

public class SecureActivity extends Activity {
    private static final int DEVICE_CREDENTIAL_REQUEST = 80;
    private CancellationSignal cancellation;
    private FrameLayout cover;
    private Button retryUnlock;
    private boolean unlocked;
    private boolean authenticating;
    private boolean promptOnResume = true;
    private Boolean pendingLockSetting;

    private boolean enabled() {
        return getSharedPreferences("app-security", Context.MODE_PRIVATE).getBoolean("enabled", false);
    }

    private boolean secure() {
        return getSystemService(KeyguardManager.class).isDeviceSecure();
    }

    @Override
    protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        if (enabled()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    @Override
    protected void onPostCreate(Bundle savedState) {
        super.onPostCreate(savedState);
        if (enabled() && !unlocked) showCover();
    }

    @Override
    protected void onPostResume() {
        super.onPostResume();
        if (!enabled() || unlocked) return;
        showCover();
        if (promptOnResume && !authenticating) {
            promptOnResume = false;
            authenticate(null);
        }
    }

    @Override
    protected void onPause() {
        if (enabled()) {
            unlocked = false;
            showCover();
            if (!authenticating) promptOnResume = true;
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (cancellation != null) cancellation.cancel();
        super.onDestroy();
    }

    private void showCover() {
        if (cover == null) {
            cover = new FrameLayout(this);
            cover.setBackgroundColor(Color.rgb(20, 27, 35));
            cover.setClickable(true);
            cover.setFocusable(true);
            retryUnlock = new Button(this);
            retryUnlock.setText(R.string.retry_unlock);
            retryUnlock.setVisibility(View.GONE);
            retryUnlock.setOnClickListener(view -> authenticate(null));
            FrameLayout.LayoutParams layout = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
            int margin = (int) (getResources().getDisplayMetrics().density * 24);
            layout.setMargins(margin, margin, margin, margin);
            cover.addView(retryUnlock, layout);
            getWindow().addContentView(cover, new ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
        cover.setVisibility(View.VISIBLE);
        cover.bringToFront();
    }

    private void showRetry() {
        showCover();
        retryUnlock.setVisibility(View.VISIBLE);
    }

    private void hideCover() {
        if (cover != null) cover.setVisibility(View.GONE);
    }

    String securityStatus() {
        JSONObject status = new JSONObject();
        try {
            status.put("enabled", enabled());
            status.put("secure", secure());
        } catch (JSONException error) {
            android.util.Log.w("Smeny", "Security status unavailable", error);
        }
        return status.toString();
    }

    void changeLock(boolean enable) {
        runOnUiThread(() -> {
            if (enable && !secure()) {
                Toast.makeText(this, "Nejprve nastavte PIN, heslo nebo gesto telefonu.", Toast.LENGTH_LONG).show();
                return;
            }
            authenticate(enable);
        });
    }

    private void authenticate(Boolean newLockSetting) {
        if (authenticating) return;
        if (!secure()) {
            if (enabled()) showRetry();
            else hideCover();
            Toast.makeText(this, "Telefon nemá nastavené zabezpečené odemykání.", Toast.LENGTH_LONG).show();
            return;
        }
        pendingLockSetting = newLockSetting;
        authenticating = true;
        showCover();
        retryUnlock.setVisibility(View.GONE);
        try {
            if (Build.VERSION.SDK_INT < 29) {
                Intent intent = getSystemService(KeyguardManager.class).createConfirmDeviceCredentialIntent(
                        "Odemknout Směny", "Zadejte PIN, heslo nebo gesto telefonu");
                if (intent == null) complete(false);
                else startActivityForResult(intent, DEVICE_CREDENTIAL_REQUEST);
                return;
            }
            BiometricPrompt.Builder prompt = new BiometricPrompt.Builder(this).setTitle("Odemknout Směny");
            if (Build.VERSION.SDK_INT >= 30) {
                prompt.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            } else {
                prompt.setDeviceCredentialAllowed(true);
            }
            cancellation = new CancellationSignal();
            prompt.build().authenticate(cancellation, getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationError(int errorCode, CharSequence error) {
                    complete(false);
                }
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    complete(true);
                }
            });
        } catch (Exception error) {
            complete(false);
            Toast.makeText(this, "Ověření nelze spustit. Zkontrolujte zámek telefonu.", Toast.LENGTH_LONG).show();
        }
    }

    private void complete(boolean success) {
        authenticating = false;
        promptOnResume = false;
        if (success) {
            if (pendingLockSetting != null) {
                getSharedPreferences("app-security", Context.MODE_PRIVATE).edit()
                        .putBoolean("enabled", pendingLockSetting).apply();
            }
            unlocked = true;
            hideCover();
            if (enabled()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        } else if (enabled()) {
            unlocked = false;
            showRetry();
        } else {
            hideCover();
        }
        pendingLockSetting = null;
    }

    @Override
    protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        if (request == DEVICE_CREDENTIAL_REQUEST) complete(result == RESULT_OK);
        if (request == AutoBackup.FOLDER_REQUEST) {
            if (result == RESULT_OK && intent != null) AutoBackup.acceptFolder(this, intent);
            else AutoBackup.record(this, "Výběr složky zrušen.");
        }
    }
}
