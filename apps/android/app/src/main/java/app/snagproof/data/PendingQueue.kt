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
) {
    val key: String get() = "$task-$itemId"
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
