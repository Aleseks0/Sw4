package cz.balikomat.plus.data

import android.content.Context
import cz.balikomat.plus.security.PinCrypto

/** Nastavení sledování. API klíč je uložený šifrovaně (Keystore), nikdy ne jako čitelný text. */
class TrackingSettings(context: Context, private val crypto: PinCrypto) {
    private val prefs = context.getSharedPreferences("tracking", Context.MODE_PRIVATE)

    var apiKey: String?
        get() = prefs.getString("key", null)?.let(crypto::decrypt)
        set(v) {
            prefs.edit().apply {
                if (v.isNullOrBlank()) remove("key") else putString("key", crypto.encrypt(v.trim()))
            }.apply()
        }

    var lastError: String?
        get() = prefs.getString("error", null)
        set(v) { prefs.edit().putString("error", v).apply() }

    var lastRunAt: Long
        get() = prefs.getLong("lastRun", 0L)
        set(v) { prefs.edit().putLong("lastRun", v).apply() }
}
