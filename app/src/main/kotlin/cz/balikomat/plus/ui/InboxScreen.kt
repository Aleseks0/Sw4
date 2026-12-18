package cz.balikomat.plus.ui

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import cz.balikomat.parser.Carrier
import cz.balikomat.plus.data.ParcelEntity
import cz.balikomat.plus.data.Source

private fun listenerEnabled(context: Context): Boolean =
    Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
        ?.contains(context.packageName) == true

@Composable
fun InboxScreen(
    pending: List<ParcelEntity>,
    onPaste: (String, (Boolean) -> Unit) -> Unit,
    onConfirm: (ParcelEntity, Carrier?) -> Unit,
    onIgnore: (ParcelEntity) -> Unit,
    trackingKeySet: Boolean,
    trackingError: String?,
    trackingLastRun: Long,
    onSaveKey: (String) -> Unit,
    onRefresh: () -> Unit,
) {
    val context = LocalContext.current
    var enabled by remember { mutableStateOf(listenerEnabled(context)) }
    var showDisclosure by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }

    // Po návratu z nastavení znovu zjistí, jestli je přístup k oznámením zapnutý.
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) enabled = listenerEnabled(context) }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs) }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        ScreenTitle("Schránka", "Odkud aplikace bere čísla zásilek a kódy. Text zpráv se neukládá.")
        Column(Modifier.padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {

            Card(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("SMS a e-mail přes oznámení", fontWeight = FontWeight.SemiBold)
                    Text(
                        if (enabled) "Zapnuto. Aplikace čte oznámení o zprávách a hledá v nich čísla zásilek a kódy."
                        else "Vypnuto. Po zapnutí aplikace vidí oznámení o příchozích zprávách.",
                        color = Palette.Muted, fontSize = 13.sp,
                    )
                    if (enabled) {
                        OutlinedButton(onClick = { context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }, modifier = Modifier.fillMaxWidth()) { Text("Spravovat v nastavení") }
                    } else {
                        Button(onClick = { showDisclosure = true }, colors = ButtonDefaults.buttonColors(containerColor = Palette.Teal), modifier = Modifier.fillMaxWidth()) { Text("Zapnout") }
                    }
                }
            }

            Card(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Vložit text zprávy", fontWeight = FontWeight.SemiBold)
                    Text("Zkopírujte SMS nebo e-mail a vložte ho sem. Stejně funguje sdílení zprávy do Balíkomatu Plus.", color = Palette.Muted, fontSize = 13.sp)
                    OutlinedButton(
                        onClick = {
                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            val text = cm.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString().orEmpty()
                            if (text.isBlank()) message = "Schránka je prázdná."
                            else onPaste(text) { found -> message = if (found) "Nalezeno, zásilka je v přehledu." else "V textu jsem nic nenašel." }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Vložit ze schránky") }
                    if (message != null) Text(message!!, color = Palette.TealInk, fontSize = 13.sp)
                }
            }

            TrackingCard(trackingKeySet, trackingError, trackingLastRun, onSaveKey, onRefresh)

            Text("ČEKÁ NA POTVRZENÍ", color = Palette.Muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
            if (pending.isEmpty()) {
                Text("Nic nečeká. Nejisté nálezy se zobrazí tady.", color = Palette.Muted, fontSize = 13.sp)
            }
            pending.forEach { p -> PendingCard(p, onConfirm, onIgnore) }
            Column(Modifier.padding(bottom = 24.dp)) {}
        }
    }

    if (showDisclosure) {
        AlertDialog(
            onDismissRequest = { showDisclosure = false },
            title = { Text("Přístup k oznámením") },
            text = {
                Text(
                    "Balíkomat Plus bude číst oznámení o SMS a e-mailech, aby v nich našel čísla zásilek a kódy k vyzvednutí. " +
                        "Zprávy se zpracují přímo v telefonu, jejich text se neukládá a nikam neodesílá. Zůstane jen číslo zásilky, " +
                        "dopravce, stav a zašifrovaný kód. Přístup můžete kdykoli vypnout v nastavení."
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    showDisclosure = false
                    context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                }) { Text("Pokračovat do nastavení") }
            },
            dismissButton = { TextButton(onClick = { showDisclosure = false }) { Text("Zrušit") } },
        )
    }
}

@Composable
private fun PendingCard(p: ParcelEntity, onConfirm: (ParcelEntity, Carrier?) -> Unit, onIgnore: (ParcelEntity) -> Unit) {
    var carrier by remember(p.id) { mutableStateOf(carrierOf(p.carrier)) }
    var picking by remember(p.id) { mutableStateOf(false) }
    Card(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CarrierIcon(carrier, 40.dp)
                Column {
                    Text(p.number, fontWeight = FontWeight.SemiBold)
                    Text(
                        "${carrier?.label ?: "Dopravce neznámý"} · jistota ${p.confidence} % · ${Source.entries.firstOrNull { it.name == p.source }?.label ?: ""}",
                        color = Palette.Muted, fontSize = 12.sp,
                    )
                }
            }
            if (carrier == null || picking) {
                Text("Vyberte dopravce:", fontSize = 13.sp)
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Carrier.entries.chunked(3).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            row.forEach { c ->
                                OutlinedButton(onClick = { carrier = c; picking = false }, modifier = Modifier.weight(1f)) { Text(c.label, fontSize = 11.sp, maxLines = 1) }
                            }
                        }
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = { onConfirm(p, carrier) },
                    enabled = carrier != null,
                    colors = ButtonDefaults.buttonColors(containerColor = Palette.Teal),
                    modifier = Modifier.weight(1f),
                ) { Text("Sledovat") }
                OutlinedButton(onClick = { onIgnore(p) }, modifier = Modifier.weight(1f)) { Text("Ignorovat") }
            }
        }
    }
}

@Composable
private fun TrackingCard(
    keySet: Boolean,
    error: String?,
    lastRun: Long,
    onSaveKey: (String) -> Unit,
    onRefresh: () -> Unit,
) {
    var key by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf(false) }
    Card(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Automatické sledování", fontWeight = FontWeight.SemiBold)
            Text(
                if (keySet) "Zapnuto přes službu 17TRACK. Stav zásilek se kontroluje přibližně každou hodinu a o změnách dostanete oznámení."
                else "Zadejte vlastní API klíč služby 17TRACK a aplikace bude stav zásilek zjišťovat sama. Bez klíče se stav doplňuje jen ze zpráv.",
                color = Palette.Muted, fontSize = 13.sp,
            )
            if (keySet && lastRun > 0) {
                Text(
                    "Naposledy zkontrolováno ${java.text.SimpleDateFormat("d. M. HH:mm", java.util.Locale("cs", "CZ")).format(java.util.Date(lastRun))}",
                    color = Palette.Muted, fontSize = 12.sp,
                )
            }
            if (error != null) Text("Poslední chyba: $error", color = Palette.AmberInk, fontSize = 12.sp)
            if (!keySet || editing) {
                androidx.compose.material3.OutlinedTextField(
                    value = key, onValueChange = { key = it },
                    label = { Text("API klíč") }, singleLine = true,
                    visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth(),
                )
                Button(
                    onClick = { onSaveKey(key); key = ""; editing = false },
                    enabled = key.length >= 8,
                    colors = ButtonDefaults.buttonColors(containerColor = Palette.Teal),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Uložit klíč") }
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(onClick = onRefresh, modifier = Modifier.weight(1f)) { Text("Zkontrolovat teď") }
                    OutlinedButton(onClick = { editing = true }, modifier = Modifier.weight(1f)) { Text("Změnit klíč") }
                }
                TextButton(onClick = { onSaveKey("") }) { Text("Vypnout a smazat klíč") }
            }
        }
    }
}
