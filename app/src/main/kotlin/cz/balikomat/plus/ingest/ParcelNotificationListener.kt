package cz.balikomat.plus.ingest

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import cz.balikomat.plus.BalikomatApp
import cz.balikomat.plus.data.Source
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Čte oznámení o SMS a e-mailech. Zpracují se jen zprávy (kategorie message/email) a text se po
 * rozpoznání zahodí, ukládá se jen číslo zásilky, dopravce, stav a zašifrovaný PIN.
 */
class ParcelNotificationListener : NotificationListenerService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName == packageName) return
        val n = sbn.notification
        if (n.category != Notification.CATEGORY_MESSAGE && n.category != Notification.CATEGORY_EMAIL) return

        val extras = n.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val body = listOfNotNull(
            extras.getCharSequence(Notification.EXTRA_BIG_TEXT),
            extras.getCharSequence(Notification.EXTRA_TEXT),
        ).joinToString("\n")
        if (body.isBlank()) return

        val container = (application as BalikomatApp).container
        scope.launch {
            val result = container.repository.ingest(title, body, Source.NOTIFICATION)
            container.notifier.notify(result)
        }
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }
}
