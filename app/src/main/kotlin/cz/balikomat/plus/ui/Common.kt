package cz.balikomat.plus.ui

import android.app.Activity
import android.view.WindowManager
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cz.balikomat.parser.Carrier
import cz.balikomat.parser.ParcelStatus
import cz.balikomat.plus.R

fun Carrier.logoRes(): Int? = when (this) {
    Carrier.ZASILKOVNA -> R.drawable.carrier_packeta
    Carrier.PPL -> R.drawable.carrier_ppl
    Carrier.DPD -> R.drawable.carrier_dpd
    Carrier.GLS -> R.drawable.carrier_gls
    Carrier.CESKA_POSTA -> R.drawable.carrier_posta
    Carrier.BALIKOVNA -> R.drawable.carrier_balikovna
    Carrier.UPS -> R.drawable.carrier_ups
    Carrier.DHL -> R.drawable.carrier_dhl
    Carrier.FEDEX -> R.drawable.carrier_fedex
}

fun carrierOf(name: String?): Carrier? = name?.let { n -> Carrier.entries.firstOrNull { it.name == n } }
fun statusOf(name: String): ParcelStatus = ParcelStatus.entries.firstOrNull { it.name == name } ?: ParcelStatus.UNKNOWN

/** Ikona dopravce z loga, nebo ikona výdejního místa, když dopravce neznáme. */
@Composable
fun CarrierIcon(carrier: Carrier?, size: Dp = 44.dp) {
    val res = carrier?.logoRes() ?: R.drawable.carrier_point
    Image(
        painter = painterResource(res),
        contentDescription = carrier?.label ?: "Neznámý dopravce",
        contentScale = ContentScale.Crop,
        modifier = Modifier.size(size).clip(RoundedCornerShape(12.dp)),
    )
}

data class StatusStyle(val label: String, val bg: Color, val fg: Color)

fun ParcelStatus.style(): StatusStyle = when (this) {
    ParcelStatus.READY_FOR_PICKUP -> StatusStyle("K vyzvednutí", Palette.AmberSoft, Palette.AmberInk)
    ParcelStatus.IN_TRANSIT -> StatusStyle("Na cestě", Palette.TealSoft, Palette.TealInk)
    ParcelStatus.DELIVERED -> StatusStyle("Doručeno", Palette.GraySoft, Palette.GrayInk)
    ParcelStatus.UNKNOWN -> StatusStyle("Stav neznámý", Palette.GraySoft, Palette.GrayInk)
}

@Composable
fun StatusPill(status: ParcelStatus) {
    val s = status.style()
    Text(
        s.label,
        color = s.fg, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
        modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(s.bg).padding(horizontal = 8.dp, vertical = 2.dp),
    )
}

@Composable
fun Card(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Box(
        modifier
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White)
            .border(1.dp, Palette.Line, RoundedCornerShape(16.dp))
            .padding(14.dp)
    ) { content() }
}

@Composable
fun ScreenTitle(title: String, subtitle: String? = null) {
    Column(Modifier.padding(horizontal = 20.dp, vertical = 12.dp)) {
        Text("BALÍKOMAT PLUS", color = Palette.Teal, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.8.sp)
        Text(title, fontSize = 28.sp, fontWeight = FontWeight.Bold, color = Palette.Ink)
        if (subtitle != null) Text(subtitle, fontSize = 13.sp, color = Palette.Muted)
    }
}

@Composable
fun EmptyState(text: String) {
    Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
        Text(text, color = Palette.Muted, fontSize = 14.sp)
    }
}

/** Po dobu zobrazení obrazovky zakáže snímky displeje a náhled v přehledu aplikací (PIN kódy). */
@Composable
fun SecureWindow() {
    val activity = LocalContext.current as? Activity
    DisposableEffect(Unit) {
        activity?.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        onDispose { activity?.window?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
    }
}

@Composable
fun RowSpaced(content: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically, content = content)
}
