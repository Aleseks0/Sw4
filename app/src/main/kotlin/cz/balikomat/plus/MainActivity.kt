package cz.balikomat.plus

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Inbox
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import cz.balikomat.parser.Carrier
import cz.balikomat.parser.ParcelStatus
import cz.balikomat.plus.data.Source
import cz.balikomat.plus.ui.BalikomatTheme
import cz.balikomat.plus.ui.CodesScreen
import cz.balikomat.plus.ui.DetailScreen
import cz.balikomat.plus.ui.InboxScreen
import cz.balikomat.plus.ui.MainViewModel
import cz.balikomat.plus.ui.ParcelsScreen
import cz.balikomat.plus.ui.Palette

class MainActivity : FragmentActivity() {
    private val vm: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleShare(intent)
        setContent { BalikomatTheme { AppRoot(vm) } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleShare(intent)
    }

    /** Text sdílený ze SMS nebo e-mailu ("Sdílet do Balíkomatu Plus"). */
    private fun handleShare(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
        vm.ingestText(text, Source.SHARE)
        intent.action = null
    }
}

private enum class Tab(val route: String, val label: String, val icon: ImageVector) {
    PARCELS("parcels", "Balíky", Icons.Filled.Inventory2),
    INBOX("inbox", "Schránka", Icons.Filled.Inbox),
    CODES("codes", "Kódy", Icons.Filled.Lock),
}

@Composable
private fun AppRoot(vm: MainViewModel) {
    val nav = rememberNavController()
    val parcels by vm.parcels.collectAsState()
    val trackingKeySet by vm.trackingKeySet.collectAsState()
    var showAdd by remember { mutableStateOf(false) }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= 33) permission.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    val backStack by nav.currentBackStackEntryAsState()
    val dest = backStack?.destination
    val showBar = Tab.entries.any { t -> dest?.hierarchy?.any { it.route == t.route } == true }

    Scaffold(
        containerColor = Palette.Ground,
        bottomBar = {
            if (showBar) NavigationBar(containerColor = Color.White) {
                Tab.entries.forEach { tab ->
                    NavigationBarItem(
                        selected = dest?.hierarchy?.any { it.route == tab.route } == true,
                        onClick = {
                            nav.navigate(tab.route) {
                                popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(tab.icon, contentDescription = null) },
                        label = { Text(tab.label) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Palette.Teal, selectedTextColor = Palette.Teal,
                            indicatorColor = Palette.TealSoft,
                        ),
                    )
                }
            }
        },
    ) { padding ->
        NavHost(nav, startDestination = Tab.PARCELS.route, modifier = Modifier.padding(padding).fillMaxSize()) {
            composable(Tab.PARCELS.route) {
                ParcelsScreen(
                    parcels = parcels,
                    onOpen = { nav.navigate("parcel/$it") },
                    onOpenCodes = { nav.navigate(Tab.CODES.route) { launchSingleTop = true } },
                    onAdd = { showAdd = true },
                )
            }
            composable(Tab.INBOX.route) {
                InboxScreen(
                    pending = parcels.orEmpty().filter { !it.confirmed },
                    onPaste = { text, done -> vm.ingestText(text, Source.PASTE, done) },
                    onConfirm = vm::confirm,
                    onIgnore = vm::ignore,
                    trackingKeySet = trackingKeySet,
                    trackingError = vm.trackingError,
                    trackingLastRun = vm.trackingLastRun,
                    onSaveKey = vm::saveTrackingKey,
                    onRefresh = vm::refreshNow,
                )
            }
            composable(Tab.CODES.route) {
                CodesScreen(
                    parcels = parcels.orEmpty().filter { it.confirmed },
                    reveal = vm::revealPin,
                    onOpen = { nav.navigate("parcel/$it") },
                    onPickedUp = { vm.setStatus(it, ParcelStatus.DELIVERED) },
                )
            }
            composable("parcel/{id}") { entry ->
                val id = entry.arguments?.getString("id")?.toLongOrNull() ?: -1L
                val parcel by remember(id) { vm.parcel(id) }.collectAsState(initial = null)
                val events by remember(id) { vm.events(id) }.collectAsState(initial = emptyList())
                DetailScreen(
                    parcel = parcel,
                    events = events,
                    reveal = vm::revealPin,
                    onBack = { nav.popBackStack() },
                    onStatus = vm::setStatus,
                    onDelete = { vm.delete(it) },
                )
            }
        }
    }

    if (showAdd) AddDialog(onDismiss = { showAdd = false }, onAdd = { n, c, s -> vm.addManual(n, c, s); showAdd = false })
}

@Composable
private fun AddDialog(onDismiss: () -> Unit, onAdd: (String, Carrier?, String?) -> Unit) {
    var number by remember { mutableStateOf("") }
    var shop by remember { mutableStateOf("") }
    var carrier by remember { mutableStateOf<Carrier?>(null) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Přidat zásilku") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(number, { number = it.trim() }, label = { Text("Číslo zásilky") }, singleLine = true)
                OutlinedTextField(shop, { shop = it }, label = { Text("Obchod (nepovinné)") }, singleLine = true)
                Text("Dopravce", fontSize = 12.sp, color = Palette.Muted)
                Carrier.entries.chunked(3).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        row.forEach { c ->
                            OutlinedButton(
                                onClick = { carrier = c },
                                modifier = Modifier.weight(1f),
                                contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 2.dp),
                            ) { Text(if (carrier == c) "✓ ${c.label}" else c.label, fontSize = 10.sp, maxLines = 1) }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { onAdd(number, carrier, shop) }, enabled = number.length >= 6) { Text("Přidat") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušit") } },
    )
}
