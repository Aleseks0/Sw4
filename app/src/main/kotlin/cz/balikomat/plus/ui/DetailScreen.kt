package cz.balikomat.plus.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import cz.balikomat.parser.ParcelStatus
import cz.balikomat.plus.data.ParcelEntity
import cz.balikomat.plus.data.TrackingEventEntity

@Composable
fun DetailScreen(
    parcel: ParcelEntity?,
    events: List<TrackingEventEntity>,
    reveal: (ParcelEntity) -> String?,
    onBack: () -> Unit,
    onStatus: (ParcelEntity, ParcelStatus) -> Unit,
    onDelete: (Long) -> Unit,
) {
    SecureWindow()
    val context = LocalContext.current
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Zpět") }
            Text("Detail zásilky", fontWeight = FontWeight.SemiBold)
        }
        if (parcel == null) { EmptyState("Zásilka už neexistuje."); return@Column }

        val carrier = carrierOf(parcel.carrier)
        val status = statusOf(parcel.status)
        var pin by remember(parcel.id) { mutableStateOf<String?>(null) }

        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                CarrierIcon(carrier, 52.dp)
                Column {
                    Text(parcel.shop ?: carrier?.label ?: "Zásilka", fontSize = 24.sp, fontWeight = FontWeight.Bold)
                    Text("${carrier?.label ?: "Dopravce neznámý"} · ${parcel.number}", color = Palette.Muted, fontFamily = FontFamily.Monospace, fontSize = 13.sp)
                }
            }

            Card(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatusPill(status)
                    Text("Stav se doplňuje ze zpráv a ze sledovací služby, pokud je v záložce Schránka zadaný API klíč.", color = Palette.Muted, fontSize = 13.sp)
                    val url = carrier?.trackingUrl(parcel.number)
                    if (url != null) {
                        OutlinedButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }, modifier = Modifier.fillMaxWidth()) {
                            Text("Sledovat u dopravce")
                        }
                    }
                    OutlinedButton(onClick = { copy(context, "Číslo zásilky", parcel.number) }, modifier = Modifier.fillMaxWidth()) {
                        Text("Zkopírovat číslo zásilky")
                    }
                }
            }

            if (events.isNotEmpty()) {
                Card(Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Průběh", fontWeight = FontWeight.SemiBold)
                        events.forEach { e ->
                            Column {
                                Text(e.text, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                                val meta = listOfNotNull(
                                    e.time?.let { java.text.SimpleDateFormat("d. M. HH:mm", java.util.Locale("cs", "CZ")).format(java.util.Date(it)) },
                                    e.location,
                                ).joinToString(" · ")
                                if (meta.isNotEmpty()) Text(meta, color = Palette.Muted, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }

            if (parcel.pinCipher != null) {
                Card(Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("KÓD K VYZVEDNUTÍ", color = Palette.Teal, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.8.sp)
                        Text(
                            pin?.chunked(3)?.joinToString(" ") ?: "••• •••",
                            fontFamily = FontFamily.Monospace, fontSize = 38.sp, fontWeight = FontWeight.Medium,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = {
                                    if (pin != null) pin = null
                                    else authenticate(context as FragmentActivity, "Zobrazit kód") { pin = reveal(parcel) }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = Palette.Teal),
                                modifier = Modifier.weight(1f),
                            ) { Text(if (pin == null) "Zobrazit kód" else "Skrýt kód") }
                            OutlinedButton(
                                onClick = { authenticate(context as FragmentActivity, "Zkopírovat kód") { reveal(parcel)?.let { copy(context, "Kód", it, sensitive = true) } } },
                                modifier = Modifier.weight(1f),
                            ) { Text("Zkopírovat") }
                        }
                        Text("Kód je šifrovaný v zařízení a smaže se po vyzvednutí.", color = Palette.Muted, fontSize = 12.sp)
                    }
                }
            }

            if (status != ParcelStatus.DELIVERED) {
                Button(
                    onClick = { onStatus(parcel, ParcelStatus.DELIVERED); onBack() },
                    colors = ButtonDefaults.buttonColors(containerColor = Palette.Ink),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Označit jako vyzvednuté") }
            }
            OutlinedButton(onClick = { onDelete(parcel.id); onBack() }, modifier = Modifier.fillMaxWidth()) { Text("Odstranit zásilku") }
        }
    }
}

private fun copy(context: Context, label: String, value: String, sensitive: Boolean = false) {
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    val clip = ClipData.newPlainText(label, value)
    if (sensitive) {
        clip.description.extras = android.os.PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
    }
    cm.setPrimaryClip(clip)
}
