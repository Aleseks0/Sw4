package cz.balikomat.plus.data

import cz.balikomat.parser.Carrier
import cz.balikomat.parser.MessageParser
import cz.balikomat.parser.ParcelStatus
import cz.balikomat.plus.security.PinCrypto
import kotlinx.coroutines.flow.Flow

/** Co se při zpracování zprávy změnilo, aby mohla aplikace poslat oznámení. */
data class IngestResult(
    val added: List<ParcelEntity> = emptyList(),
    val becameReady: List<ParcelEntity> = emptyList(),
    val pinStored: Boolean = false,
    /** Kolik zásilek (nebo PIN kódů) parser ve zprávě našel, i když už byly uložené. */
    val found: Int = 0,
) {
    val isEmpty get() = added.isEmpty() && becameReady.isEmpty() && !pinStored
}

class ParcelRepository(private val dao: ParcelDao, private val crypto: PinCrypto) {

    fun observeAll(): Flow<List<ParcelEntity>> = dao.observeAll()
    fun observe(id: Long): Flow<ParcelEntity?> = dao.observe(id)

    /**
     * Zpracuje text zprávy. Text se neukládá, zůstane jen to, co parser našel
     * (číslo zásilky, dopravce, stav, zašifrovaný PIN).
     */
    suspend fun ingest(sender: String?, text: String, source: Source): IngestResult {
        val parsed = MessageParser.parse(sender, text)
        val now = System.currentTimeMillis()

        if (parsed.isEmpty()) {
            val (carrier, pin) = MessageParser.parsePinOnly(sender, text) ?: return IngestResult()
            if (carrier == null) return IngestResult()
            val target = dao.latestOpenForCarrier(carrier.name) ?: return IngestResult()
            dao.update(target.copy(pinCipher = crypto.encrypt(pin), updatedAt = now))
            return IngestResult(pinStored = true, found = 1)
        }

        val added = mutableListOf<ParcelEntity>()
        val ready = mutableListOf<ParcelEntity>()
        for (p in parsed) {
            val existing = dao.findByNumber(p.number)
            if (existing == null) {
                val entity = ParcelEntity(
                    number = p.number,
                    carrier = p.carrier?.name,
                    status = p.status.name,
                    pinCipher = p.pin?.let(crypto::encrypt),
                    source = source.name,
                    confidence = p.confidence,
                    confirmed = !p.needsConfirmation,
                    createdAt = now,
                    updatedAt = now,
                )
                val id = dao.insert(entity)
                if (id > 0) {
                    val saved = entity.copy(id = id)
                    if (saved.confirmed) added += saved
                    if (saved.confirmed && p.status == ParcelStatus.READY_FOR_PICKUP) ready += saved
                }
            } else {
                val newStatus = when {
                    p.status == ParcelStatus.UNKNOWN -> existing.status
                    existing.status == ParcelStatus.DELIVERED.name -> existing.status
                    else -> p.status.name
                }
                val updated = existing.copy(
                    carrier = existing.carrier ?: p.carrier?.name,
                    status = newStatus,
                    pinCipher = p.pin?.let(crypto::encrypt) ?: existing.pinCipher,
                    updatedAt = now,
                )
                dao.update(updated)
                if (existing.confirmed && newStatus == ParcelStatus.READY_FOR_PICKUP.name &&
                    existing.status != ParcelStatus.READY_FOR_PICKUP.name
                ) ready += updated
            }
        }
        return IngestResult(added, ready, pinStored = parsed.any { it.pin != null }, found = parsed.size)
    }

    suspend fun addManual(number: String, carrier: Carrier?, shop: String?) {
        val now = System.currentTimeMillis()
        dao.insert(
            ParcelEntity(
                number = number.trim(), carrier = carrier?.name, shop = shop?.ifBlank { null },
                status = ParcelStatus.UNKNOWN.name, source = Source.MANUAL.name,
                confidence = 100, confirmed = true, createdAt = now, updatedAt = now,
            )
        )
    }

    suspend fun confirm(p: ParcelEntity, carrier: Carrier?) =
        dao.update(p.copy(confirmed = true, carrier = carrier?.name ?: p.carrier, updatedAt = System.currentTimeMillis()))

    suspend fun ignore(p: ParcelEntity) = dao.update(p.copy(ignored = true))

    suspend fun setStatus(p: ParcelEntity, status: ParcelStatus) {
        val clearPin = status == ParcelStatus.DELIVERED
        dao.update(
            p.copy(status = status.name, pinCipher = if (clearPin) null else p.pinCipher, updatedAt = System.currentTimeMillis())
        )
    }

    suspend fun delete(id: Long) = dao.delete(id)

    fun revealPin(p: ParcelEntity): String? = p.pinCipher?.let(crypto::decrypt)

    suspend fun cleanupPins(maxAgeMillis: Long): Int =
        dao.clearStalePins(System.currentTimeMillis() - maxAgeMillis)
}
