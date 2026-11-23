package app.snagproof.router

import kotlin.math.ceil

/** Every AI task in PLAN §4.4. */
enum class TaskId(val label: String) {
    T0b("Audio transcription"),
    T1("Sort a sentence"),
    T2("Draft the item"),
    T3("Photo pre-check"),
    T4("Cloud check"),
    T5("Defect outline"),
    T6("Re-walk match"),
    T7("Before/after"),
    T8("Confirm sign-off"),
    T9("Summary"),
    T10("Trade message"),
    T11("Extract items"),
    T12("Video sweep"),
}

enum class Connectivity { OFFLINE, METERED, ONLINE }

/** On-device model state, as reported by the SDK plus our own busy/evicted tracking. */
enum class ModelState { AVAILABLE, DOWNLOADABLE, DOWNLOADING, UNAVAILABLE, BUSY, EVICTED;
    val usable: Boolean get() = this == AVAILABLE || this == BUSY
}

/** Mirrors com.google.firebase.ai.InferenceMode; kept separate so the router stays plain JVM code. */
enum class Mode { PREFER_ON_DEVICE, ONLY_ON_DEVICE, PREFER_IN_CLOUD, ONLY_IN_CLOUD;
    companion object {
        fun parse(s: String?): Mode? = entries.firstOrNull { it.name.equals(s?.trim(), ignoreCase = true) }
    }
}

enum class Action { CALL, QUEUE, SKIP, FALLBACK_RULES, CHUNK }

enum class ReasonCode {
    KILLED, FORCED_CLOUD, FORCED_ON_DEVICE, NEEDS_CLOUD, TOO_LONG, PRIVATE_SITE, MODEL_BUSY,
    BACKGROUND, OFFLINE, LOW_BATTERY, MODEL_NOT_READY, POLICY,
}

data class Needs(val image: Int = 0, val audio: Boolean = false, val video: Boolean = false, val tools: Boolean = false)

/** The Remote Config values the router reads (PLAN §5.6). */
data class RouterConfig(
    val routes: Map<TaskId, Mode> = DEFAULT_ROUTES,
    val killed: Set<TaskId> = emptySet(),
    val forceCloud: Boolean = false,
    val forceOnDevice: Boolean = false,
    val batteryFloorPct: Int = 15,
    val tokenBudget: Int = 3600,
) {
    fun routeFor(task: TaskId): Mode = routes[task] ?: DEFAULT_ROUTES.getValue(task)

    companion object {
        val DEFAULT_ROUTES: Map<TaskId, Mode> = mapOf(
            TaskId.T0b to Mode.ONLY_IN_CLOUD,
            TaskId.T1 to Mode.PREFER_ON_DEVICE,
            TaskId.T2 to Mode.PREFER_ON_DEVICE,
            TaskId.T3 to Mode.ONLY_ON_DEVICE,
            TaskId.T4 to Mode.ONLY_IN_CLOUD,
            TaskId.T5 to Mode.ONLY_IN_CLOUD,
            TaskId.T6 to Mode.PREFER_ON_DEVICE,
            TaskId.T7 to Mode.ONLY_IN_CLOUD,
            TaskId.T8 to Mode.ONLY_IN_CLOUD,
            TaskId.T9 to Mode.PREFER_ON_DEVICE,
            TaskId.T10 to Mode.PREFER_ON_DEVICE,
            TaskId.T11 to Mode.PREFER_ON_DEVICE,
            TaskId.T12 to Mode.ONLY_IN_CLOUD,
        )
    }
}

data class RouteInput(
    val task: TaskId,
    val connectivity: Connectivity,
    val batteryPct: Int = 100,
    val lowPower: Boolean = false,
    val model: ModelState,
    val needs: Needs = Needs(),
    val estTokens: Int = 0,
    val privacyStrict: Boolean = false,
    val rc: RouterConfig = RouterConfig(),
    val nowMs: Long = 0L,
    val backoffUntilMs: Long? = null,
    val foreground: Boolean = true,
)

data class RouteDecision(
    val action: Action,
    val mode: Mode?,
    val reason: ReasonCode,
    /** Plain words shown on the inference pill and stored as modelCalls.router_reason. */
    val explain: String,
) {
    val runsOnDeviceOnly: Boolean get() = action == Action.CALL && mode == Mode.ONLY_ON_DEVICE
}

/**
 * The Smart Router (PLAN §4.5). Pure function: the first matching rule wins.
 *
 * 1 kill switch, 2 forced cloud (2b forced on-device), 3 task capability, 4 token budget, 5 private site,
 * 6 busy backoff (6b app in background), 7 offline, 8 battery, 9 Remote Config default.
 */
object SmartRouter {

    private val PRIVATE_TASKS = setOf(TaskId.T1, TaskId.T2, TaskId.T6, TaskId.T9, TaskId.T10, TaskId.T11)
    private val RULE_TASKS = setOf(TaskId.T1, TaskId.T10)
    private val CHUNK_TASKS = setOf(TaskId.T9, TaskId.T11)

    /** ceil(chars / 4) plus 1,000 tokens per image (PLAN §8). */
    fun estimateTokens(chars: Int, images: Int = 0): Int = ceil(chars / 4.0).toInt() + 1000 * images

    fun decide(i: RouteInput): RouteDecision {
        val offline = i.connectivity == Connectivity.OFFLINE
        val route = i.rc.routeFor(i.task)

        // 1. Kill switch.
        if (i.task in i.rc.killed) return RouteDecision(Action.SKIP, null, ReasonCode.KILLED, "Turned off by your admin")

        // 2. Forced cloud (A/B switch).
        if (i.rc.forceCloud) {
            return if (offline) RouteDecision(Action.QUEUE, Mode.ONLY_IN_CLOUD, ReasonCode.FORCED_CLOUD, "Cloud only (test switch): waiting for signal")
            else RouteDecision(Action.CALL, Mode.ONLY_IN_CLOUD, ReasonCode.FORCED_CLOUD, "Cloud only (test switch)")
        }

        // 3. Task capability: what the on-device model can't take.
        val cloudWhy = when {
            i.needs.audio -> "audio"
            i.needs.video -> "video"
            i.needs.image > 1 -> "photo comparison"
            i.needs.tools -> "tools"
            route == Mode.ONLY_IN_CLOUD -> "photo check"
            else -> null
        }
        if (cloudWhy != null) {
            return if (offline) RouteDecision(Action.QUEUE, Mode.ONLY_IN_CLOUD, ReasonCode.NEEDS_CLOUD, "Needs the cloud: $cloudWhy. Waiting for signal")
            else RouteDecision(Action.CALL, Mode.ONLY_IN_CLOUD, ReasonCode.NEEDS_CLOUD, "Needs the cloud: $cloudWhy")
        }

        // 2b. Forced on-device (A/B switch); only for tasks the device can run at all.
        if (i.rc.forceOnDevice) {
            return onDeviceOnly(i, ReasonCode.FORCED_ON_DEVICE, "On this device only (test switch)")
        }

        // 4. Token budget.
        if (i.estTokens > i.rc.tokenBudget) {
            return when {
                !offline -> RouteDecision(Action.CALL, Mode.PREFER_IN_CLOUD, ReasonCode.TOO_LONG, "Too long for on-device")
                i.task in CHUNK_TASKS -> RouteDecision(Action.CHUNK, Mode.ONLY_ON_DEVICE, ReasonCode.TOO_LONG, "Too long for on-device: splitting it up")
                else -> RouteDecision(Action.QUEUE, Mode.PREFER_IN_CLOUD, ReasonCode.TOO_LONG, "Too long for on-device: waiting for signal")
            }
        }

        // 5. Private site: never leaves the phone.
        if (i.privacyStrict && i.task in PRIVATE_TASKS) {
            return when {
                i.model.usable -> RouteDecision(Action.CALL, Mode.ONLY_ON_DEVICE, ReasonCode.PRIVATE_SITE, "Private site: kept on this device")
                i.task in RULE_TASKS -> RouteDecision(Action.FALLBACK_RULES, null, ReasonCode.PRIVATE_SITE, "Private site: using rules until the on-device model is ready")
                else -> RouteDecision(Action.QUEUE, Mode.ONLY_ON_DEVICE, ReasonCode.PRIVATE_SITE, "Private site: waiting for the on-device model")
            }
        }

        // 6. On-device model busy (per-app quota): back off to the cloud.
        if (i.model == ModelState.BUSY && i.backoffUntilMs != null && i.nowMs < i.backoffUntilMs) {
            return if (!offline) RouteDecision(Action.CALL, Mode.PREFER_IN_CLOUD, ReasonCode.MODEL_BUSY, "On-device model busy: using the cloud")
            else RouteDecision(Action.QUEUE, Mode.PREFER_IN_CLOUD, ReasonCode.MODEL_BUSY, "On-device model busy: waiting")
        }

        // 6b. On-device inference is foreground only.
        if (!i.foreground) {
            return if (!offline) RouteDecision(Action.CALL, Mode.ONLY_IN_CLOUD, ReasonCode.BACKGROUND, "App in the background: using the cloud")
            else RouteDecision(Action.QUEUE, null, ReasonCode.BACKGROUND, "App in the background: waiting")
        }

        // 7. No signal.
        if (offline) {
            return when {
                i.model.usable -> RouteDecision(Action.CALL, Mode.ONLY_ON_DEVICE, ReasonCode.OFFLINE, "No signal: running on this device")
                i.task in RULE_TASKS -> RouteDecision(Action.FALLBACK_RULES, null, ReasonCode.OFFLINE, "No signal: using keyword rules")
                else -> RouteDecision(Action.QUEUE, null, ReasonCode.OFFLINE, "No signal and no on-device model: waiting for signal")
            }
        }

        // 8. Battery.
        if (i.lowPower || i.batteryPct < i.rc.batteryFloorPct) {
            return RouteDecision(Action.CALL, Mode.PREFER_IN_CLOUD, ReasonCode.LOW_BATTERY, "Saving battery")
        }

        // 9. Remote Config default.
        return when (route) {
            Mode.ONLY_ON_DEVICE -> onDeviceOnly(i, ReasonCode.POLICY, "On this device")
            Mode.PREFER_ON_DEVICE ->
                if (i.model.usable) RouteDecision(Action.CALL, route, ReasonCode.POLICY, "On this device: fast and private")
                else RouteDecision(Action.CALL, route, ReasonCode.MODEL_NOT_READY, "On-device model not ready: using the cloud")
            Mode.PREFER_IN_CLOUD -> RouteDecision(Action.CALL, route, ReasonCode.POLICY, "Cloud first")
            Mode.ONLY_IN_CLOUD -> RouteDecision(Action.CALL, route, ReasonCode.POLICY, "Needs the cloud")
        }
    }

    private fun onDeviceOnly(i: RouteInput, reason: ReasonCode, explain: String): RouteDecision = when {
        i.model.usable -> RouteDecision(Action.CALL, Mode.ONLY_ON_DEVICE, reason, explain)
        i.task in RULE_TASKS -> RouteDecision(Action.FALLBACK_RULES, null, ReasonCode.MODEL_NOT_READY, "On-device model not ready: using keyword rules")
        i.task == TaskId.T3 -> RouteDecision(Action.SKIP, null, ReasonCode.MODEL_NOT_READY, "On-device model not ready: skipped")
        else -> RouteDecision(Action.QUEUE, null, ReasonCode.MODEL_NOT_READY, "On-device model not ready: waiting")
    }
}
