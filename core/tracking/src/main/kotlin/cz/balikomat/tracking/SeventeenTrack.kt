package cz.balikomat.tracking

import cz.balikomat.parser.ParcelStatus
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.time.OffsetDateTime
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

fun interface HttpPost {
    fun post(url: String, headers: Map<String, String>, body: String): Pair<Int, String>
}

class UrlConnectionPost : HttpPost {
    override fun post(url: String, headers: Map<String, String>, body: String): Pair<Int, String> {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            c.connectTimeout = 15_000
            c.readTimeout = 20_000
            c.doOutput = true
            headers.forEach { (k, v) -> c.setRequestProperty(k, v) }
            c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            return code to (stream?.bufferedReader()?.use { it.readText() } ?: "")
        } finally {
            c.disconnect()
        }
    }
}

/**
 * Sledování přes agregátor 17TRACK (API v2.2). Uživatel si zadá vlastní klíč.
 *
 * POZOR: formát požadavků a odpovědí je napsaný podle veřejné dokumentace z paměti a zatím
 * nebyl ověřen proti skutečné službě. Před nasazením ho vyzkoušejte se svým klíčem.
 */
class SeventeenTrack(
    private val apiKey: String,
    private val http: HttpPost = UrlConnectionPost(),
    private val baseUrl: String = "https://api.17track.net/track/v2.2",
) : TrackingProvider {

    override suspend fun fetch(number: String, firstTime: Boolean): TrackingResult = withContext(Dispatchers.IO) {
        if (firstTime) call("/register", number) // již zaregistrované číslo vrátí "rejected", což nevadí
        parseTrackInfo(call("/gettrackinfo", number), number)
    }

    private fun call(path: String, number: String): String {
        val body = buildJsonArray { add(buildJsonObject { put("number", number) }) }.toString()
        val (code, text) = try {
            http.post(baseUrl + path, mapOf("17token" to apiKey, "Content-Type" to "application/json"), body)
        } catch (e: java.io.IOException) {
            throw TrackingException("Síťová chyba: ${e.message}", retryable = true)
        }
        if (code == 401 || code == 403) throw TrackingException("Neplatný API klíč (HTTP $code).", retryable = false)
        if (code !in 200..299) throw TrackingException("Služba vrátila HTTP $code.", retryable = code >= 500 || code == 429)
        return text
    }

    companion object {
        private val json = Json { ignoreUnknownKeys = true }

        /** Převede odpověď `gettrackinfo` pro dané číslo. Veřejné kvůli testům. */
        fun parseTrackInfo(response: String, number: String): TrackingResult {
            val root = json.parseToJsonElement(response).jsonObject
            val code = root["code"]?.jsonPrimitive?.intOrNull
            if (code != null && code != 0) {
                throw TrackingException("Služba vrátila chybu $code.", retryable = false)
            }
            val accepted = root["data"]?.jsonObject?.get("accepted")?.jsonArray ?: JsonArray(emptyList())
            val item = accepted.map { it.jsonObject }.firstOrNull { it["number"]?.jsonPrimitive?.contentOrNull == number }
                ?: return TrackingResult(null, emptyList())
            val info = item["track_info"] as? JsonObject ?: return TrackingResult(null, emptyList())

            val status = mapStatus(info["latest_status"]?.jsonObject?.get("status")?.jsonPrimitive?.contentOrNull)
            val events = (info["tracking"] as? JsonObject)?.get("providers")?.jsonArray.orEmpty()
                .flatMap { it.jsonObject["events"]?.jsonArray.orEmpty() }
                .mapNotNull { e ->
                    val o = e as? JsonObject ?: return@mapNotNull null
                    val text = o["description"]?.str() ?: return@mapNotNull null
                    TrackingEvent(parseTime(o["time_iso"]?.str()), text, o["location"]?.str())
                }
                .sortedByDescending { it.timeMillis ?: 0L }
            return TrackingResult(status, events)
        }

        private fun JsonElement.str(): String? = (this as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }

        fun mapStatus(s: String?): ParcelStatus? = when (s) {
            "AvailableForPickup" -> ParcelStatus.READY_FOR_PICKUP
            "Delivered" -> ParcelStatus.DELIVERED
            "InTransit", "OutForDelivery", "InfoReceived", "DeliveryFailure" -> ParcelStatus.IN_TRANSIT
            else -> null // NotFound, Expired, Exception, neznámé hodnoty: stav neměníme
        }

        private fun parseTime(s: String?): Long? {
            if (s == null) return null
            return runCatching { OffsetDateTime.parse(s).toInstant().toEpochMilli() }
                .recoverCatching { Instant.parse(s).toEpochMilli() }
                .getOrNull()
        }
    }
}
