package cz.balikomat.plus

import android.app.Application
import androidx.room.Room
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import cz.balikomat.plus.data.AppDatabase
import cz.balikomat.plus.data.MIGRATION_1_2
import cz.balikomat.plus.data.TrackingSettings
import cz.balikomat.plus.data.ParcelRepository
import cz.balikomat.plus.ingest.Notifier
import cz.balikomat.plus.ingest.PinCleanupWorker
import cz.balikomat.plus.ingest.TrackingWorker
import cz.balikomat.plus.security.PinCrypto
import java.util.concurrent.TimeUnit

/** Ruční "service locator", aby se obešel Hilt. Pro tuto velikost aplikace stačí. */
class AppContainer(app: Application) {
    private val db = Room.databaseBuilder(app, AppDatabase::class.java, "balikomat.db")
        .addMigrations(MIGRATION_1_2)
        .build()
    private val crypto = PinCrypto()
    val repository = ParcelRepository(db.parcels(), crypto)
    val trackingSettings = TrackingSettings(app, crypto)
    val notifier = Notifier(app)
}

class BalikomatApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
        container.notifier.createChannels()
        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "pin-cleanup",
            ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<PinCleanupWorker>(1, TimeUnit.DAYS).build(),
        )
        if (container.trackingSettings.apiKey != null) TrackingWorker.schedule(this)
    }
}
