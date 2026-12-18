package cz.balikomat.parser

/**
 * Rozpoznává čísla zásilek a PIN kódy v textu SMS a e-mailů. Čistý Kotlin bez závislosti na Androidu.
 * Formáty čísel jsou orientační a je potřeba je průběžně ověřovat podle dokumentace dopravců.
 */
object MessageParser {

    private val zasilkovna = Regex("""\bZ\d{9,10}\b""")
    private val ups = Regex("""\b1Z[A-Z0-9]{16}\b""")
    private val s10 = Regex("""\b[A-Z]{2}\d{9}[A-Z]{2}\b""")
    private val digits14 = Regex("""\b\d{14}\b""")
    private val digits10 = Regex("""\b\d{10}\b""")
    private val digits11 = Regex("""\b\d{11,12}\b""")
    private val pinRegex = Regex(
        """(?i)(?:k[óo]d|pin|heslo)[^\d\n]{0,30}?(\d{3}[ -]\d{3}|\d{4,8})(?!\d)"""
    )

    private val contextWords = Regex("""(?i)zásilk|balík|balik|doru[cč]|vyzved|objedn|sledov|parcel|package|shipment""")

    private val senderHints: List<Pair<Regex, Carrier>> = listOf(
        Regex("(?i)z[aá]silkovna|packeta") to Carrier.ZASILKOVNA,
        Regex("(?i)\\bppl\\b") to Carrier.PPL,
        Regex("(?i)\\bdpd\\b") to Carrier.DPD,
        Regex("(?i)\\bgls\\b") to Carrier.GLS,
        Regex("(?i)bal[ií]kovna") to Carrier.BALIKOVNA,
        Regex("(?i)[cč]esk[aá] po[sš]ta|po[sš]ta online|postaonline") to Carrier.CESKA_POSTA,
        Regex("(?i)\\bups\\b") to Carrier.UPS,
        Regex("(?i)\\bdhl\\b") to Carrier.DHL,
        Regex("(?i)fedex") to Carrier.FEDEX,
    )

    private val pickupWords = Regex("""(?i)k vyzvednut[ií]|p[rř]ipravena? k|čeká na vyzvednut|vyzvedn[ěe]te""")
    private val deliveredWords = Regex("""(?i)byl[ao]? (?:úspěšně )?doru[cč]en|doru[cč]en[ao]? (?:dnes|včera|na adresu)|vyzvednut[ao]""")
    private val transitWords = Regex("""(?i)na cest[eě]|bude doru[cč]en|doru[cč]íme|p[rř]edán[ao] dopravci|odesl[aá]n|dnes mezi|doru[cč]en[ií] (?:dnes|z[ií]tra)""")

    fun parse(sender: String?, text: String): List<ParsedParcel> {
        val normalized = text.replace('\u00A0', ' ').replace(Regex("""[ \t]+"""), " ")
        val carrierHint = detectCarrier(sender, normalized)
        val hasContext = contextWords.containsMatchIn(normalized)
        val status = detectStatus(normalized)

        val found = LinkedHashMap<String, Pair<Carrier?, Int>>()
        fun add(number: String, carrier: Carrier?, base: Int) {
            val score = (base + if (hasContext) 5 else 0).coerceAtMost(99)
            val prev = found[number]
            if (prev == null || prev.second < score) found[number] = carrier to score
        }

        zasilkovna.findAll(normalized).forEach { add(it.value, Carrier.ZASILKOVNA, 92) }
        ups.findAll(normalized).forEach { add(it.value, Carrier.UPS, 92) }
        s10.findAll(normalized).forEach { m ->
            val num = m.value
            val validCheck = s10CheckDigitValid(num)
            val carrier = when {
                carrierHint == Carrier.BALIKOVNA -> Carrier.BALIKOVNA
                carrierHint == Carrier.CESKA_POSTA -> Carrier.CESKA_POSTA
                num.endsWith("CZ") && num.startsWith("BA") -> Carrier.BALIKOVNA
                num.endsWith("CZ") -> Carrier.CESKA_POSTA
                else -> carrierHint ?: Carrier.CESKA_POSTA // zahraniční zásilka předaná poštou
            }
            add(num, carrier, if (validCheck) 90 else 78)
        }
        digits14.findAll(normalized).forEach {
            add(it.value, carrierHint ?: Carrier.DPD.takeIf { hasContext }, if (carrierHint == Carrier.DPD) 88 else 55)
        }
        digits11.findAll(normalized).forEach {
            val carrier = carrierHint?.takeIf { c -> c == Carrier.PPL || c == Carrier.GLS || c == Carrier.FEDEX }
            add(it.value, carrier, if (carrier != null) 86 else 42)
        }

        if (hasContext) {
            digits10.findAll(normalized).forEach { add(it.value, null, 40) }
        }

        // Číslo, které je ve skutečnosti PIN (stejná čísla), mezi zásilkami nechceme.
        val pins = pinRegex.findAll(normalized).map { it.groupValues[1].replace(" ", "").replace("-", "") }.toList()
        val pin = pins.firstOrNull { p -> found.keys.none { it.contains(p) } }

        return found.map { (number, v) ->
            ParsedParcel(
                number = number,
                carrier = v.first,
                pin = if (found.size == 1) pin else null,
                status = status,
                confidence = v.second,
            )
        }.sortedByDescending { it.confidence }
    }

    /** PIN bez čísla zásilky (např. samostatná SMS s kódem k boxu). */
    fun parsePinOnly(sender: String?, text: String): Pair<Carrier?, String>? {
        val pin = pinRegex.find(text)?.groupValues?.get(1)?.replace(" ", "")?.replace("-", "") ?: return null
        return detectCarrier(sender, text) to pin
    }

    fun detectCarrier(sender: String?, text: String): Carrier? {
        val hay = listOfNotNull(sender, text).joinToString(" ")
        return senderHints.firstOrNull { (re, _) -> re.containsMatchIn(hay) }?.second
    }

    private val futureWords = Regex("""(?i)bude doru[cč]en|doru[cč]íme|dnes mezi|doru[cč]en[ií] (?:dnes|z[ií]tra)""")

    private fun detectStatus(text: String): ParcelStatus = when {
        pickupWords.containsMatchIn(text) -> ParcelStatus.READY_FOR_PICKUP
        futureWords.containsMatchIn(text) -> ParcelStatus.IN_TRANSIT
        deliveredWords.containsMatchIn(text) -> ParcelStatus.DELIVERED
        transitWords.containsMatchIn(text) -> ParcelStatus.IN_TRANSIT
        else -> ParcelStatus.UNKNOWN
    }

    /** Kontrolní číslice podle UPU S10 (váhy 8,6,4,2,3,5,9,7). */
    fun s10CheckDigitValid(number: String): Boolean {
        if (number.length != 13) return false
        val digits = number.substring(2, 11).map { it - '0' }
        val weights = intArrayOf(8, 6, 4, 2, 3, 5, 9, 7)
        val sum = (0 until 8).sumOf { digits[it] * weights[it] }
        var check = 11 - sum % 11
        if (check == 10) check = 0 else if (check == 11) check = 5
        return check == digits[8]
    }
}
