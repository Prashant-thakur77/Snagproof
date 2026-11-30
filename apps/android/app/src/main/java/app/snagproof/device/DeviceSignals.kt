package app.snagproof.device

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.PowerManager
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import app.snagproof.router.Connectivity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Live connectivity, battery and power state, plus the "simulate offline" debug switch. */
class DeviceSignals(private val context: Context, private val settings: DebugSettings) {

    private val cm = context.getSystemService(ConnectivityManager::class.java)
    private val _real = MutableStateFlow(readNow())
    /** The real network state (ignores the debug switch). */
    val realConnectivity: StateFlow<Connectivity> = _real.asStateFlow()

    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { _real.value = readNow() }
        override fun onLost(network: Network) { _real.value = readNow() }
        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) { _real.value = readNow() }
    }

    init {
        runCatching { cm.registerDefaultNetworkCallback(callback) }
    }

    private fun readNow(): Connectivity {
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return Connectivity.OFFLINE
        if (!caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return Connectivity.OFFLINE
        return if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)) Connectivity.ONLINE else Connectivity.METERED
    }

    /** What the router sees: the debug switch can force offline. */
    fun connectivity(): Connectivity = if (settings.simulateOffline.value) Connectivity.OFFLINE else _real.value

    fun batteryPct(): Int {
        val pct = context.getSystemService(BatteryManager::class.java)?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
        return if (pct in 0..100) pct else 100
    }

    fun lowPower(): Boolean = context.getSystemService(PowerManager::class.java)?.isPowerSaveMode == true

    fun foreground(): Boolean =
        ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
}
