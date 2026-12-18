package cz.balikomat.plus.ingest

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import cz.balikomat.parser.Carrier
import cz.balikomat.plus.MainActivity
import cz.balikomat.plus.R
import cz.balikomat.plus.data.IngestResult
import cz.balikomat.plus.data.ParcelEntity

class Notifier(private val context: Context) {
    private val nm = context.getSystemService(NotificationManager::class.java)

    fun createChannels() {
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, "Zásilky", NotificationManager.IMPORTANCE_DEFAULT)
        )
    }

    fun notify(result: IngestResult) {
        if (result.isEmpty) return
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        result.becameReady.forEach { post(it, "K vyzvednutí", "Zásilka ${label(it)} čeká na vyzvednutí. Kód najdete v aplikaci.") }
        result.added.filter { it !in result.becameReady }
            .forEach { post(it, "Nová zásilka", "Přidána zásilka ${label(it)}.") }
    }

    private fun label(p: ParcelEntity): String {
        val c = p.carrier?.let { runCatching { Carrier.valueOf(it).label }.getOrNull() }
        return listOfNotNull(c, p.number).joinToString(" ")
    }

    /** PIN se do oznámení záměrně nedává, oznámení může být vidět na zamčené obrazovce. */
    private fun post(p: ParcelEntity, title: String, text: String) {
        val open = PendingIntent.getActivity(
            context, p.id.toInt(),
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val n = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(text)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        nm.notify(p.id.toInt(), n)
    }

    private companion object { const val CHANNEL = "parcels" }
}
