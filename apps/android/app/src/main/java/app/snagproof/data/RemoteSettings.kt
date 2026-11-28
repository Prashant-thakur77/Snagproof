package app.snagproof.data

import app.snagproof.android.BuildConfig
import app.snagproof.router.Mode
import app.snagproof.router.RouterConfig
import app.snagproof.router.TaskId
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import com.google.firebase.remoteconfig.FirebaseRemoteConfigSettings

/** Remote Config with bundled defaults matching remoteconfig.template.json (PLAN §5.6). */
class RemoteSettings(private val rc: FirebaseRemoteConfig) {

    init {
        val defaults = mutableMapOf<String, Any>(
            "router_force_cloud" to false,
            "router_force_on_device" to false,
            "router_battery_floor_pct" to 15L,
            "model_cloud_text" to "gemini-3.5-flash-lite",
            "model_cloud_vision" to "gemini-3.8-flash",
            "model_cloud_compare" to "gemini-4-hydrogen",
            "model_cloud_av" to "gemini-3.8-flash",
            "verify_auto_send_min_conf" to 0.6,
            "rewalk_match_min_conf" to 0.5,
            "token_budget_android" to 3600L,
        )
        RouterConfig.DEFAULT_ROUTES.forEach { (t, m) -> defaults["route_${t.name}"] = m.name }
        TaskId.entries.forEach { defaults["kill_${it.name}"] = false }
        rc.setConfigSettingsAsync(
            FirebaseRemoteConfigSettings.Builder()
                .setMinimumFetchIntervalInSeconds(if (BuildConfig.DEBUG) 0 else 3600)
                .build(),
        )
        rc.setDefaultsAsync(defaults)
    }

    fun fetch() {
        rc.fetchAndActivate()
    }

    val modelCloudText: String get() = rc.getString("model_cloud_text").ifBlank { "gemini-3.5-flash-lite" }
    val modelCloudVision: String get() = rc.getString("model_cloud_vision").ifBlank { "gemini-3.8-flash" }
    val modelCloudCompare: String get() = rc.getString("model_cloud_compare").ifBlank { "gemini-4-hydrogen" }
    val rewalkMatchMinConf: Double get() = rc.getDouble("rewalk_match_min_conf").takeIf { it > 0.0 } ?: 0.5

    fun routerConfig(forceCloud: Boolean, forceOnDevice: Boolean): RouterConfig = RouterConfig(
        routes = TaskId.entries.associateWith { t ->
            Mode.parse(rc.getString("route_${t.name}")) ?: RouterConfig.DEFAULT_ROUTES.getValue(t)
        },
        killed = TaskId.entries.filter { rc.getBoolean("kill_${it.name}") }.toSet(),
        forceCloud = forceCloud || rc.getBoolean("router_force_cloud"),
        forceOnDevice = forceOnDevice || rc.getBoolean("router_force_on_device"),
        batteryFloorPct = rc.getLong("router_battery_floor_pct").toInt().takeIf { it > 0 } ?: 15,
        tokenBudget = rc.getLong("token_budget_android").toInt().takeIf { it > 0 } ?: 3600,
    )
}
