package cz.balikomat.plus.ingest

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import cz.balikomat.plus.BalikomatApp
import cz.balikomat.tracking.SeventeenTrack
import cz.balikomat.tracking.TrackingException
import java.util.concurrent.TimeUnit

/** Pravidelně zjišťuje stav nedoručených zásilek přes sledovací službu a upozorní na změny. */
class TrackingWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as BalikomatApp).container
        val settings = container.trackingSettings
        val key = settings.apiKey ?: return Result.success()
        return try {
            val result = container.repository.refreshTracking(SeventeenTrack(key))
            container.notifier.notify(result)
            settings.lastError = null
            settings.lastRunAt = System.currentTimeMillis()
            Result.success()
        } catch (e: TrackingException) {
            settings.lastError = e.message
            if (e.retryable) Result.retry() else Result.success()
        }
    }

    companion object {
        private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        fun schedule(context: Context) {
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "tracking", ExistingPeriodicWorkPolicy.UPDATE,
                PeriodicWorkRequestBuilder<TrackingWorker>(1, TimeUnit.HOURS).setConstraints(online).build(),
            )
        }

        fun runNow(context: Context) {
            WorkManager.getInstance(context).enqueueUniqueWork(
                "tracking-now", ExistingWorkPolicy.REPLACE,
                OneTimeWorkRequestBuilder<TrackingWorker>().setConstraints(online).build(),
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork("tracking")
        }
    }
}
