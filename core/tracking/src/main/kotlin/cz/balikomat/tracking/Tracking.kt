package cz.balikomat.tracking

import cz.balikomat.parser.ParcelStatus

data class TrackingEvent(val timeMillis: Long?, val text: String, val location: String?)

/** [status] je null, když služba o zásilce zatím nic neví (zásilka ještě nebyla předána dopravci). */
data class TrackingResult(val status: ParcelStatus?, val events: List<TrackingEvent>)

class TrackingException(message: String, val retryable: Boolean) : Exception(message)

/** Zdroj stavů zásilek. Další zdroje (přímá API dopravců, vlastní server) se přidají jako další implementace. */
interface TrackingProvider {
    /** @param firstTime true, když zásilka ještě nebyla u služby zaregistrovaná. */
    suspend fun fetch(number: String, firstTime: Boolean): TrackingResult
}
