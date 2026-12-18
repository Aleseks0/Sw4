package cz.balikomat.tracking

import cz.balikomat.parser.ParcelStatus
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** Vzorové odpovědi jsou napsané podle dokumentace, ne zachycené ze skutečné služby. */
class SeventeenTrackTest {

    private val sample = """
        {"code":0,"data":{"accepted":[{"number":"Z4821937560","carrier":3011,
          "track_info":{"latest_status":{"status":"AvailableForPickup"},
            "tracking":{"providers":[{"events":[
              {"time_iso":"2026-12-17T09:10:00+01:00","description":"Připraveno k vyzvednutí","location":"Z-Box Praha 4"},
              {"time_iso":"2026-12-16T21:30:00Z","description":"Odesláno z depa","location":null}
            ]}]}}}],"rejected":[]}}
    """.trimIndent()

    @Test
    fun `mapuje stav a udalosti od nejnovejsi`() {
        val r = SeventeenTrack.parseTrackInfo(sample, "Z4821937560")
        assertEquals(ParcelStatus.READY_FOR_PICKUP, r.status)
        assertEquals(2, r.events.size)
        assertEquals("Připraveno k vyzvednutí", r.events[0].text)
        assertEquals("Z-Box Praha 4", r.events[0].location)
        assertNull(r.events[1].location)
        assertTrue(r.events[0].timeMillis!! > r.events[1].timeMillis!!)
    }

    @Test
    fun `neznama zasilka vraci prazdny vysledek`() {
        val r = SeventeenTrack.parseTrackInfo("""{"code":0,"data":{"accepted":[],"rejected":[{"number":"X"}]}}""", "X")
        assertNull(r.status)
        assertTrue(r.events.isEmpty())
    }

    @Test
    fun `chyba sluzby se prevede na vyjimku`() {
        try {
            SeventeenTrack.parseTrackInfo("""{"code":-18010002,"data":{}}""", "X")
            fail()
        } catch (e: TrackingException) {
            assertTrue(!e.retryable)
        }
    }

    @Test
    fun `status mapping`() {
        assertEquals(ParcelStatus.DELIVERED, SeventeenTrack.mapStatus("Delivered"))
        assertEquals(ParcelStatus.IN_TRANSIT, SeventeenTrack.mapStatus("OutForDelivery"))
        assertNull(SeventeenTrack.mapStatus("NotFound"))
        assertNull(SeventeenTrack.mapStatus(null))
    }

    @Test
    fun `neplatny klic je trvala chyba a prvni volani registruje`() {
        val calls = mutableListOf<String>()
        val provider = SeventeenTrack("klic", { url, headers, _ ->
            calls += url.substringAfterLast('/')
            assertEquals("klic", headers["17token"])
            200 to sample
        })
        val r = runBlocking { provider.fetch("Z4821937560", firstTime = true) }
        assertEquals(listOf("register", "gettrackinfo"), calls)
        assertEquals(ParcelStatus.READY_FOR_PICKUP, r.status)

        val denied = SeventeenTrack("zly", { _, _, _ -> 401 to "" })
        try {
            runBlocking { denied.fetch("Z1", firstTime = false) }
            fail()
        } catch (e: TrackingException) {
            assertTrue(!e.retryable)
        }
    }
}
