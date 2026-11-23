package app.snagproof.device

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** Debug switches from the Settings screen. They feed the router; they persist across launches. */
class DebugSettings(context: Context) {
    private val prefs = context.getSharedPreferences("snag_debug", Context.MODE_PRIVATE)

    private fun flag(key: String) = MutableStateFlow(prefs.getBoolean(key, false))

    private val _forceCloud = flag("force_cloud")
    private val _forceOnDevice = flag("force_on_device")
    private val _simulateOffline = flag("simulate_offline")
    private val _onboarded = flag("onboarded")
    private val _sunMode = flag("sun_mode")
    val sunMode: StateFlow<Boolean> = _sunMode
    fun setSunMode(v: Boolean) = set("sun_mode", _sunMode, v)

    val forceCloud: StateFlow<Boolean> = _forceCloud
    val forceOnDevice: StateFlow<Boolean> = _forceOnDevice
    val simulateOffline: StateFlow<Boolean> = _simulateOffline
    val onboarded: StateFlow<Boolean> = _onboarded

    private fun set(key: String, flow: MutableStateFlow<Boolean>, v: Boolean) {
        prefs.edit().putBoolean(key, v).apply()
        flow.value = v
    }

    fun setForceCloud(v: Boolean) { set("force_cloud", _forceCloud, v); if (v) set("force_on_device", _forceOnDevice, false) }
    fun setForceOnDevice(v: Boolean) { set("force_on_device", _forceOnDevice, v); if (v) set("force_cloud", _forceCloud, false) }
    fun setSimulateOffline(v: Boolean) = set("simulate_offline", _simulateOffline, v)
    fun setOnboarded(v: Boolean) = set("onboarded", _onboarded, v)
}
