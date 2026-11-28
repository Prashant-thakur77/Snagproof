package app.snagproof.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

@Serializable
data class PendingTask(
    val task: String,
    val projectId: String,
    val itemId: String,
    val walkId: String,
    val localPath: String,
    /** T7 re-walk check: what the inspector said. */
    val quote: String = "",
) {
    /** One cloud task per item; a re-walk check is one per item and re-walk. */
    val key: String get() = if (task == "T7") "$task-$itemId-$walkId" else "$task-$itemId"
}

/** Progress of one re-walk cloud check (T7 then T8), published by the worker to the capture screen. */
data class RecheckUpdate(
    val key: String,
    /** "checking", "in_cloud" or "queued". */
    val lookSource: String,
    val lookExplain: String = "",
    val lookModel: String = "",
    val lookLatencyMs: Long = 0,
    val look: String? = null,
    val lookNote: String? = null,
    val confirm: String? = null,
    val confirmModel: String = "",
    val confirmLatencyMs: Long = 0,
    val decision: app.snagproof.ai.ClosureDecision? = null,
)

/** In-process channel from CloudTaskWorker to the open capture screen. Firestore holds the durable copy. */
object RecheckBus {
    private val _updates = MutableStateFlow<Map<String, RecheckUpdate>>(emptyMap())
    val updates: StateFlow<Map<String, RecheckUpdate>> = _updates.asStateFlow()

    @Synchronized fun put(u: RecheckUpdate) {
        _updates.value = _updates.value + (u.key to u)
    }
}

/** PendingTaskQueue (PLAN §4.8): cloud tasks waiting for signal. WorkManager runs them; this list drives the UI. */
class PendingQueue(context: Context) {
    private val prefs = context.getSharedPreferences("snag_pending", Context.MODE_PRIVATE)
    private val ser = ListSerializer(PendingTask.serializer())
    private val _tasks = MutableStateFlow(load())
    val tasks: StateFlow<List<PendingTask>> = _tasks.asStateFlow()

    private fun load(): List<PendingTask> =
        runCatching { Json.decodeFromString(ser, prefs.getString("tasks", "[]") ?: "[]") }.getOrDefault(emptyList())

    @Synchronized fun add(t: PendingTask) {
        val next = _tasks.value.filterNot { it.key == t.key } + t
        prefs.edit().putString("tasks", Json.encodeToString(ser, next)).apply()
        _tasks.value = next
    }

    @Synchronized fun remove(key: String) {
        val next = _tasks.value.filterNot { it.key == key }
        prefs.edit().putString("tasks", Json.encodeToString(ser, next)).apply()
        _tasks.value = next
    }

    fun has(task: String, itemId: String) = _tasks.value.any { it.key == "$task-$itemId" }
}
