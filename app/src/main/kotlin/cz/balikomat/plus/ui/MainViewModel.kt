package cz.balikomat.plus.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import cz.balikomat.parser.Carrier
import cz.balikomat.parser.ParcelStatus
import cz.balikomat.plus.BalikomatApp
import cz.balikomat.plus.data.ParcelEntity
import cz.balikomat.plus.data.Source
import cz.balikomat.plus.ingest.TrackingWorker
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class MainViewModel(app: Application) : AndroidViewModel(app) {
    private val container = (app as BalikomatApp).container
    private val repo = container.repository

    val parcels: StateFlow<List<ParcelEntity>?> =
        repo.observeAll().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    fun parcel(id: Long) = repo.observe(id)
    fun events(id: Long) = repo.observeEvents(id)

    private val settings = container.trackingSettings
    private val _trackingKeySet = MutableStateFlow(settings.apiKey != null)
    val trackingKeySet: StateFlow<Boolean> = _trackingKeySet
    val trackingError: String? get() = settings.lastError
    val trackingLastRun: Long get() = settings.lastRunAt

    fun saveTrackingKey(key: String) {
        settings.apiKey = key
        settings.lastError = null
        _trackingKeySet.value = settings.apiKey != null
        if (settings.apiKey != null) {
            TrackingWorker.schedule(getApplication())
            TrackingWorker.runNow(getApplication())
        } else {
            TrackingWorker.cancel(getApplication())
        }
    }

    fun refreshNow() = TrackingWorker.runNow(getApplication())

    fun revealPin(p: ParcelEntity): String? = repo.revealPin(p)

    fun addManual(number: String, carrier: Carrier?, shop: String?) =
        viewModelScope.launch { repo.addManual(number, carrier, shop) }

    fun confirm(p: ParcelEntity, carrier: Carrier?) = viewModelScope.launch { repo.confirm(p, carrier) }
    fun ignore(p: ParcelEntity) = viewModelScope.launch { repo.ignore(p) }
    fun setStatus(p: ParcelEntity, s: ParcelStatus) = viewModelScope.launch { repo.setStatus(p, s) }
    fun delete(id: Long) = viewModelScope.launch { repo.delete(id) }

    /** Zpracuje sdílený nebo vložený text. Vrací počet nalezených zásilek přes [onDone]. */
    fun ingestText(text: String, source: Source, onDone: (found: Boolean) -> Unit = {}) = viewModelScope.launch {
        val r = repo.ingest(null, text, source)
        container.notifier.notify(r)
        onDone(r.found > 0)
    }
}
