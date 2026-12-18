package cz.balikomat.plus.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import cz.balikomat.parser.ParcelStatus
import cz.balikomat.plus.data.ParcelEntity

@Composable
fun CodesScreen(
    parcels: List<ParcelEntity>,
    reveal: (ParcelEntity) -> String?,
    onOpen: (Long) -> Unit,
    onPickedUp: (ParcelEntity) -> Unit,
) {
    SecureWindow()
    val context = LocalContext.current
    var unlocked by remember { mutableStateOf(false) }
    val items = parcels.filter { it.pinCipher != null && statusOf(it.status) != ParcelStatus.DELIVERED }

    Column(Modifier.fillMaxSize()) {
        ScreenTitle("Kódy", "Jen pro zásilky, které čekají na vyzvednutí.")
        Button(
            onClick = {
                if (unlocked) unlocked = false
                else authenticate(context as FragmentActivity, "Odemknout kódy") { unlocked = true }
            },
            colors = ButtonDefaults.buttonColors(containerColor = Palette.Ink),
            modifier = Modifier.padding(horizontal = 20.dp).fillMaxWidth(),
        ) { Text(if (unlocked) "Skrýt kódy" else "Odemknout kódy") }

        if (items.isEmpty()) {
            EmptyState("Žádný kód nečeká. Kódy z SMS se objeví tady.")
        } else {
            LazyColumn(
                contentPadding = androidx.compose.foundation.layout.PaddingValues(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(items, key = { it.id }) { p ->
                    val carrier = carrierOf(p.carrier)
                    Card(Modifier.fillMaxWidth()) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                CarrierIcon(carrier, 36.dp)
                                Column {
                                    Text(p.shop ?: carrier?.label ?: "Zásilka", fontWeight = FontWeight.SemiBold)
                                    Text(p.number, color = Palette.Muted, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
                                }
                            }
                            Text(
                                if (unlocked) reveal(p)?.chunked(3)?.joinToString(" ") ?: "—" else "••• •••",
                                fontFamily = FontFamily.Monospace, fontSize = 36.sp, fontWeight = FontWeight.Medium,
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedButton(onClick = { onOpen(p.id) }, modifier = Modifier.weight(1f)) { Text("Detail") }
                                OutlinedButton(onClick = { onPickedUp(p) }, modifier = Modifier.weight(1f)) { Text("Vyzvednuto") }
                            }
                        }
                    }
                }
            }
        }
    }
}
