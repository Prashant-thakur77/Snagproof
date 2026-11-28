package app.snagproof.data

import android.content.Context
import android.os.Build
import android.util.Log
import app.snagproof.android.BuildConfig
import app.snagproof.ai.AiResult
import app.snagproof.ai.Prompts
import app.snagproof.router.RouteDecision
import app.snagproof.router.TaskId
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

sealed interface Session {
    data object Loading : Session
    data class Ready(val uid: String, val project: Project) : Session
    data class Error(val message: String) : Session
}

/** Firestore and Auth access. Writes are fire-and-forget so they queue in the offline cache. */
class Repo(private val context: Context) {
    val auth: FirebaseAuth = FirebaseAuth.getInstance()
    val db: FirebaseFirestore = FirebaseFirestore.getInstance()
    private val prefs = context.getSharedPreferences("snag_repo", Context.MODE_PRIVATE)

    private val _session = MutableStateFlow<Session>(Session.Loading)
    val session: StateFlow<Session> = _session.asStateFlow()

    val project: Project? get() = (session.value as? Session.Ready)?.project

    var lastWalkId: String?
        get() = prefs.getString("last_walk", null)
        set(v) { prefs.edit().putString("last_walk", v).apply() }

    suspend fun start() {
        _session.value = Session.Loading
        try {
            val user = auth.currentUser ?: withTimeoutOrNull(20_000) { auth.signInAnonymously().await().user }
            ?: throw IllegalStateException("Sign-in timed out. Check your connection and try again.")
            val uid = user.uid
            val pid = "demo-$uid"
            val ref = db.collection("projects").document(pid)
            val snap = runCatching { withTimeoutOrNull(8_000) { ref.get().await() } }.getOrNull()
            val rooms = DEFAULT_ROOMS
            if (snap == null || !snap.exists()) {
                ref.set(
                    mapOf(
                        "name" to "Unit 2B final punch",
                        "rooms" to rooms,
                        "member_uids" to listOf(uid),
                        "roles" to mapOf(uid to "pm"),
                        "privacy_strict" to false,
                        "demo" to true,
                        "created_at" to FieldValue.serverTimestamp(),
                    ),
                    SetOptions.merge(),
                ).addOnFailureListener { Log.w(TAG, "project create failed", it) }
                _session.value = Session.Ready(uid, Project(pid, "Unit 2B final punch", rooms, false))
            } else {
                @Suppress("UNCHECKED_CAST")
                val r = (snap.get("rooms") as? List<String>)?.takeIf { it.isNotEmpty() } ?: rooms
                _session.value = Session.Ready(
                    uid,
                    Project(pid, snap.getString("name") ?: "Unit 2B final punch", r, snap.getBoolean("privacy_strict") ?: false),
                )
            }
        } catch (t: Throwable) {
            Log.w(TAG, "start failed", t)
            _session.value = Session.Error(
                "Couldn't sign in: ${t.message ?: t.javaClass.simpleName}. " +
                    "Anonymous sign-in must be enabled for this Firebase project, and the first launch needs signal.",
            )
        }
    }

    fun setPrivacyStrict(p: Project, v: Boolean) {
        db.collection("projects").document(p.id).update("privacy_strict", v)
        val s = session.value as? Session.Ready ?: return
        _session.value = s.copy(project = s.project.copy(privacyStrict = v))
    }

    fun itemsFlow(projectId: String): Flow<List<Item>> = callbackFlow {
        val reg = db.collection("projects").document(projectId).collection("items")
            .orderBy("number", Query.Direction.ASCENDING)
            .addSnapshotListener { qs, e ->
                if (e != null) { Log.w(TAG, "items listener", e); return@addSnapshotListener }
                trySend(qs?.documents?.map { Item.from(it) } ?: emptyList())
            }
        awaitClose { reg.remove() }
    }

    fun itemFlow(projectId: String, itemId: String): Flow<Item?> = callbackFlow {
        val reg = itemRef(projectId, itemId).addSnapshotListener { d, _ ->
            trySend(d?.takeIf { it.exists() }?.let { Item.from(it) })
        }
        awaitClose { reg.remove() }
    }

    fun modelCallsFlow(projectId: String, walkId: String): Flow<List<ModelCallRow>> = callbackFlow {
        val reg = db.collection("projects").document(projectId).collection("walks").document(walkId)
            .collection("modelCalls").addSnapshotListener { qs, e ->
                if (e != null) { Log.w(TAG, "calls listener", e); return@addSnapshotListener }
                trySend(qs?.documents?.map { ModelCallRow.from(it) }?.sortedBy { it.atMs } ?: emptyList())
            }
        awaitClose { reg.remove() }
    }

    fun itemRef(projectId: String, itemId: String): DocumentReference =
        db.collection("projects").document(projectId).collection("items").document(itemId)

    fun newItemRef(projectId: String): DocumentReference =
        db.collection("projects").document(projectId).collection("items").document()

    /** Local, per-project item number (a provisional local count; PLAN §5.2). */
    @Synchronized fun nextNumber(projectId: String): Int {
        val n = prefs.getInt("num_$projectId", 0) + 1
        prefs.edit().putInt("num_$projectId", n).apply()
        return n
    }

    fun startWalk(projectId: String, modelStatus: String, kind: String = "initial"): String {
        val ref = db.collection("projects").document(projectId).collection("walks").document()
        ref.set(
            mapOf(
                "kind" to kind,
                "status" to "recording",
                "platform" to "android",
                "capture" to mapOf("source_kind" to "phone_camera", "adapter_version" to BuildConfig.VERSION_NAME),
                "device" to mapOf(
                    "platform" to "android", "model" to Build.MODEL, "os" to "Android ${Build.VERSION.RELEASE}",
                    "on_device_model_status" to modelStatus,
                ),
                "started_at" to FieldValue.serverTimestamp(),
                "counts" to mapOf("items" to 0, "on_device_calls" to 0, "cloud_calls" to 0),
            ),
        ).addOnFailureListener { Log.w(TAG, "walk create failed", it) }
        lastWalkId = ref.id
        return ref.id
    }

    fun endWalk(projectId: String, walkId: String, durationS: Double, items: Int, onDevice: Int, cloud: Int) {
        db.collection("projects").document(projectId).collection("walks").document(walkId).set(
            mapOf(
                "status" to "ready",
                "ended_at" to FieldValue.serverTimestamp(),
                "duration_s" to durationS,
                "counts" to mapOf("items" to items, "on_device_calls" to onDevice, "cloud_calls" to cloud),
            ),
            SetOptions.merge(),
        )
    }

    /** Every model call, written to projects/{p}/walks/{w}/modelCalls (PLAN §4.7). */
    fun logCall(
        projectId: String, walkId: String, task: TaskId, decision: RouteDecision, r: AiResult<*>?,
        offline: Boolean, itemId: String? = null,
    ) {
        val src = r?.source ?: "rules"
        db.collection("projects").document(projectId).collection("walks").document(walkId).collection("modelCalls").add(
            mapOf(
                "task" to task.name,
                "platform" to "android",
                "requested_mode" to (decision.mode?.name ?: "RULES"),
                "router_action" to decision.action.name,
                "inference_source" to src,
                "model" to (r?.model ?: "keyword rules"),
                "router_reason" to decision.reason.name,
                "router_explain" to decision.explain,
                "latency_ms" to (r?.latencyMs ?: 0L),
                "tokens_in_est" to (r?.tokensIn ?: 0),
                "tokens_out_est" to (r?.tokensOut ?: 0),
                "est_cost_usd" to (r?.estCostUsd ?: 0.0),
                "ok" to (r?.ok ?: true),
                "error_code" to r?.errorCode,
                "offline_at_call" to offline,
                "item_id" to itemId,
                "app_version" to BuildConfig.VERSION_NAME,
                "prompt_version" to Prompts.VERSION,
                "client_at_ms" to System.currentTimeMillis(),
                "at" to FieldValue.serverTimestamp(),
            ),
        ).addOnFailureListener { Log.w(TAG, "modelCall log failed", it) }
    }

    /** Re-walk: every item not signed off and not dismissed, with its first-walk photo (cache first when offline). */
    suspend fun openItems(projectId: String): List<app.snagproof.ai.OpenItem> {
        val col = db.collection("projects").document(projectId).collection("items")
        val qs = runCatching { withTimeoutOrNull(8_000) { col.get().await() } }.getOrNull()
            ?: runCatching { col.get(com.google.firebase.firestore.Source.CACHE).await() }.getOrNull()
            ?: return emptyList()
        return qs.documents
            .filter { it.get("dismissed_at") == null && it.getString("status") != "closed" }
            .map { d ->
                val it = Item.from(d)
                app.snagproof.ai.OpenItem(
                    id = it.id, number = it.number, title = it.title, description = it.description, room = it.room,
                    locationDetail = it.locationDetail,
                    beforeLocal = it.localPath?.takeIf { p -> java.io.File(p).exists() },
                    beforeUrl = it.frameUrl,
                )
            }
            .sortedBy { it.number }
    }

    companion object {
        const val TAG = "SnagRepo"
        val DEFAULT_ROOMS = listOf("Kitchen", "Bathroom", "Bedroom", "Hallway", "Living room")
    }
}
