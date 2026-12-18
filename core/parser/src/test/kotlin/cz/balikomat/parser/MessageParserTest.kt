package cz.balikomat.parser

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MessageParserTest {

    @Test
    fun `zasilkovna sms s cislem a pinem`() {
        val r = MessageParser.parse(
            "Zasilkovna",
            "Zásilka Z4821937560 je připravena k vyzvednutí. Kód do boxu: 482917."
        ).single()
        assertEquals("Z4821937560", r.number)
        assertEquals(Carrier.ZASILKOVNA, r.carrier)
        assertEquals("482917", r.pin)
        assertEquals(ParcelStatus.READY_FOR_PICKUP, r.status)
        assertFalse(r.needsConfirmation)
    }

    @Test
    fun `pin s mezerou se normalizuje`() {
        val r = MessageParser.parse("Zásilkovna", "Zásilka Z4821937560 čeká v boxu. Váš PIN: 482 917")
        assertEquals("482917", r.single().pin)
    }

    @Test
    fun `ppl cislo jen s klicovym slovem`() {
        val r = MessageParser.parse(null, "Zásilka PPL č. 40283719465 bude doručena dnes mezi 14. a 16. hodinou.").single()
        assertEquals(Carrier.PPL, r.carrier)
        assertEquals("40283719465", r.number)
        assertEquals(ParcelStatus.IN_TRANSIT, r.status)
        assertNull(r.pin)
    }

    @Test
    fun `dpd 14 cislic`() {
        val r = MessageParser.parse("DPD", "Vaše zásilka DPD 15012345678901 bude doručena zítra.").single()
        assertEquals(Carrier.DPD, r.carrier)
        assertFalse(r.needsConfirmation)
    }

    @Test
    fun `ceska posta s10 s platnou kontrolni cislici`() {
        // RR 12345678 + kontrolní číslice 5 (viz s10CheckDigitValid) + CZ
        val num = "RR123456785CZ"
        assertTrue(MessageParser.s10CheckDigitValid(num))
        val r = MessageParser.parse("Česká pošta", "Vaše zásilka $num byla doručena na adresu.").single()
        assertEquals(Carrier.CESKA_POSTA, r.carrier)
        assertEquals(ParcelStatus.DELIVERED, r.status)
    }

    @Test
    fun `balikovna podle klicoveho slova`() {
        val r = MessageParser.parse("Balíkovna", "Balíkovna: zásilka BA123456789CZ je připravena k vyzvednutí, kód 731904").single()
        assertEquals(Carrier.BALIKOVNA, r.carrier)
        assertEquals("731904", r.pin)
    }

    @Test
    fun `cislo objednavky bez dopravce vyzaduje potvrzeni`() {
        val r = MessageParser.parse("info@e-shop.cz", "Objednávka 7788123456 byla odeslána. Sledování zásilky najdete v účtu.").single()
        assertNull(r.carrier)
        assertTrue(r.needsConfirmation)
    }

    @Test
    fun `ups a gls`() {
        assertEquals(Carrier.UPS, MessageParser.parse(null, "UPS tracking 1Z999AA10123456784").single().carrier)
        assertEquals(Carrier.GLS, MessageParser.parse("GLS", "GLS balík 51234567890 doručíme dnes").single().carrier)
    }

    @Test
    fun `bezny text nic nenajde`() {
        assertTrue(MessageParser.parse("Kamarád", "Ahoj, zítra v 18:00 u mě, tel 602123456").isEmpty())
    }

    @Test
    fun `pin nesmi byt cislo zasilky`() {
        val r = MessageParser.parse("Zásilkovna", "Zásilka Z4821937560, kód Z4821937560").single()
        assertNull(r.pin)
    }

    @Test
    fun `samostatny pin`() {
        val (carrier, pin) = MessageParser.parsePinOnly("Zásilkovna", "Váš kód pro vyzvednutí je 4455")!!
        assertEquals(Carrier.ZASILKOVNA, carrier)
        assertEquals("4455", pin)
    }
}
