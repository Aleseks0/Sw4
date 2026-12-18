package cz.balikomat.plus.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cz.balikomat.parser.ParcelStatus
import cz.balikomat.plus.data.ParcelEntity
import cz.balikomat.plus.data.Source

private enum class Filter(val label: String) {
    ALL("Vše"), TRANSIT("Na cestě"), PICKUP("K vyzvednutí"), DONE("Doručeno")
}

@Composable
fun ParcelsScreen(
    parcels: List<ParcelEntity>?,
    onOpen: (Long) -> Unit,
    onOpenCodes: () -> Unit,
    onAdd: () -> Unit,
) {
    var filter by rememberSaveable { mutableStateOf(Filter.ALL) }
    val confirmed = parcels.orEmpty().filter { it.confirmed }
    val withPin = confirmed.count { it.pinCipher != null && statusOf(it.status) == ParcelStatus.READY_FOR_PICKUP }
    fun matches(p: ParcelEntity, f: Filter) = when (f) {
        Filter.ALL -> true
        Filter.TRANSIT -> statusOf(p.status).let { it == ParcelStatus.IN_TRANSIT || it == ParcelStatus.UNKNOWN }
        Filter.PICKUP -> statusOf(p.status) == ParcelStatus.READY_FOR_PICKUP
        Filter.DONE -> statusOf(p.status) == ParcelStatus.DELIVERED
    }
    val shown = confirmed.filter { matches(it, filter) }

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            ScreenTitle("Balíky", "${confirmed.size} zásilek")

            if (withPin > 0) {
                Card(Modifier.padding(horizontal = 20.dp).fillMaxWidth().clickable(onClick = onOpenCodes)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("$withPin ${if (withPin == 1) "kód čeká" else "kódů čeká"} na vyzvednutí", fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                            Text("Klepněte pro zobrazení", color = Palette.Muted, fontSize = 13.sp)
                        }
                        Text("Zobrazit", color = Palette.Teal, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            LazyRow(contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(Filter.entries) { f ->
                    FilterChip(
                        selected = filter == f,
                        onClick = { filter = f },
                        label = { Text("${f.label} · ${confirmed.count { matches(it, f) }}") },
                    )
                }
            }

            when {
                parcels == null -> Box(Modifier.fillMaxSize())
                shown.isEmpty() -> EmptyState(
                    if (confirmed.isEmpty()) "Zatím tu nic není. Zapněte čtení oznámení v záložce Schránka, sdílejte sem SMS nebo přidejte zásilku tlačítkem +."
                    else "V tomto filtru nic není."
                )
                else -> LazyColumn(
                    contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(shown, key = { it.id }) { ParcelRow(it) { onOpen(it.id) } }
                }
            }
        }
        FloatingActionButton(
            onClick = onAdd,
            containerColor = Palette.Teal,
            contentColor = androidx.compose.ui.graphics.Color.White,
            modifier = Modifier.align(Alignment.BottomEnd).padding(20.dp),
        ) { Icon(Icons.Filled.Add, contentDescription = "Přidat zásilku") }
    }
}

@Composable
private fun ParcelRow(p: ParcelEntity, onClick: () -> Unit) {
    val carrier = carrierOf(p.carrier)
    Card(Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            CarrierIcon(carrier)
            Column(Modifier.weight(1f)) {
                Row {
                    Text(p.shop ?: carrier?.label ?: "Zásilka", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    Text(Source.entries.firstOrNull { it.name == p.source }?.label ?: "", color = Palette.Muted, fontSize = 12.sp)
                }
                Text("${carrier?.label ?: "Dopravce neznámý"} · ${p.number}", color = Palette.Muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Box(Modifier.padding(top = 6.dp)) { StatusPill(statusOf(p.status)) }
            }
        }
    }
}
