package cz.balikomat.parser

/** Podporovaní dopravci. [trackingUrl] vrací veřejný odkaz na sledování u dopravce (bez API klíče). */
enum class Carrier(val label: String, private val urlTemplate: String?) {
    ZASILKOVNA("Zásilkovna", "https://tracking.packeta.com/cs/?id=%s"),
    PPL("PPL", "https://www.ppl.cz/vyhledat-zasilku?shipmentId=%s"),
    DPD("DPD", "https://www.dpd.com/cz/cs/dalsi-sluzby/sledovani-zasilek/?parcelNumber=%s"),
    GLS("GLS", "https://gls-group.com/CZ/cs/sledovani-zasilek?match=%s"),
    CESKA_POSTA("Česká pošta", "https://www.postaonline.cz/trackandtrace/-/zasilka/cislo?parcelNumbers=%s"),
    BALIKOVNA("Balíkovna", "https://www.postaonline.cz/trackandtrace/-/zasilka/cislo?parcelNumbers=%s"),
    UPS("UPS", "https://www.ups.com/track?tracknum=%s"),
    DHL("DHL", "https://www.dhl.com/cz-cs/home/tracking.html?tracking-id=%s"),
    FEDEX("FedEx", "https://www.fedex.com/fedextrack/?trknbr=%s");

    fun trackingUrl(number: String): String? = urlTemplate?.format(number)
}

enum class ParcelStatus { UNKNOWN, IN_TRANSIT, READY_FOR_PICKUP, DELIVERED }

/** Jeden nález ve zprávě. [confidence] je 0–100. */
data class ParsedParcel(
    val number: String,
    val carrier: Carrier?,
    val pin: String?,
    val status: ParcelStatus,
    val confidence: Int,
) {
    val needsConfirmation: Boolean get() = confidence < AUTO_ACCEPT_THRESHOLD || carrier == null

    companion object {
        const val AUTO_ACCEPT_THRESHOLD = 70
    }
}
