package cz.balikomat.plus.ingest

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import cz.balikomat.plus.BalikomatApp
import java.util.concurrent.TimeUnit

/** Jednou denně smaže PIN kódy doručených nebo dlouho neaktuálních zásilek. */
class PinCleanupWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val repo = (applicationContext as BalikomatApp).container.repository
        repo.cleanupPins(TimeUnit.DAYS.toMillis(14))
        return Result.success()
    }
}
