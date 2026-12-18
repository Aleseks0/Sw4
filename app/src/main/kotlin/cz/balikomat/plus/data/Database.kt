package cz.balikomat.plus.data

import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.Transaction
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "parcels", indices = [Index("number", unique = true)])
data class ParcelEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val number: String,
    /** Název hodnoty [cz.balikomat.parser.Carrier] nebo null, když dopravce není znám. */
    val carrier: String?,
    val shop: String? = null,
    /** Název hodnoty [cz.balikomat.parser.ParcelStatus]. */
    val status: String,
    /** PIN zašifrovaný klíčem z Android Keystore (Base64), nikdy ne v čitelné podobě. */
    val pinCipher: String? = null,
    /** Název hodnoty [Source]. */
    val source: String,
    val confidence: Int,
    /** false = čeká na potvrzení uživatelem v obrazovce Schránka. */
    val confirmed: Boolean,
    val ignored: Boolean = false,
    val createdAt: Long,
    val updatedAt: Long,
    /** true, když už je číslo zaregistrované u sledovací služby. */
    @ColumnInfo(defaultValue = "0") val trackingRegistered: Boolean = false,
    val lastCheckedAt: Long? = null,
)

@Entity(tableName = "tracking_events", indices = [Index("parcelId")])
data class TrackingEventEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val parcelId: Long,
    val time: Long?,
    val text: String,
    val location: String?,
)

enum class Source(val label: String) {
    NOTIFICATION("Oznámení"),
    SHARE("Sdílení"),
    PASTE("Vloženo"),
    MANUAL("Ručně"),
}

@Dao
interface ParcelDao {
    @Query("SELECT * FROM parcels WHERE ignored = 0 ORDER BY updatedAt DESC")
    fun observeAll(): Flow<List<ParcelEntity>>

    @Query("SELECT * FROM parcels WHERE id = :id")
    fun observe(id: Long): Flow<ParcelEntity?>

    @Query("SELECT * FROM parcels WHERE number = :number LIMIT 1")
    suspend fun findByNumber(number: String): ParcelEntity?

    @Query(
        "SELECT * FROM parcels WHERE carrier = :carrier AND confirmed = 1 AND ignored = 0 " +
            "AND status != 'DELIVERED' ORDER BY updatedAt DESC LIMIT 1"
    )
    suspend fun latestOpenForCarrier(carrier: String): ParcelEntity?

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insert(parcel: ParcelEntity): Long

    @Update
    suspend fun update(parcel: ParcelEntity)

    @Query("DELETE FROM parcels WHERE id = :id")
    suspend fun delete(id: Long)

    @Query("SELECT * FROM parcels WHERE confirmed = 1 AND ignored = 0 AND status != 'DELIVERED'")
    suspend fun activeForTracking(): List<ParcelEntity>

    @Query("SELECT * FROM tracking_events WHERE parcelId = :parcelId ORDER BY time DESC, id ASC")
    fun observeEvents(parcelId: Long): Flow<List<TrackingEventEntity>>

    @Query("DELETE FROM tracking_events WHERE parcelId = :parcelId")
    suspend fun deleteEvents(parcelId: Long)

    @Insert
    suspend fun insertEvents(events: List<TrackingEventEntity>)

    @Transaction
    suspend fun replaceEvents(parcelId: Long, events: List<TrackingEventEntity>) {
        deleteEvents(parcelId)
        insertEvents(events)
    }

    /** Smaže PIN u doručených zásilek a u všeho, co se dlouho nezměnilo. */
    @Query("UPDATE parcels SET pinCipher = NULL WHERE pinCipher IS NOT NULL AND (status = 'DELIVERED' OR updatedAt < :before)")
    suspend fun clearStalePins(before: Long): Int
}

@Database(entities = [ParcelEntity::class, TrackingEventEntity::class], version = 2, exportSchema = true)
abstract class AppDatabase : RoomDatabase() {
    abstract fun parcels(): ParcelDao
}

val MIGRATION_1_2 = object : Migration(1, 2) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE parcels ADD COLUMN trackingRegistered INTEGER NOT NULL DEFAULT 0")
        db.execSQL("ALTER TABLE parcels ADD COLUMN lastCheckedAt INTEGER")
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS tracking_events (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, " +
                "parcelId INTEGER NOT NULL, time INTEGER, text TEXT NOT NULL, location TEXT)"
        )
        db.execSQL("CREATE INDEX IF NOT EXISTS index_tracking_events_parcelId ON tracking_events (parcelId)")
    }
}
