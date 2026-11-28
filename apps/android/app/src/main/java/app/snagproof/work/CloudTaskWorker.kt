package app.snagproof.work

import android.content.Context
import android.graphics.BitmapFactory
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import app.snagproof.ai.AiResult
import app.snagproof.ai.FixCheck
import app.snagproof.ai.FixConfirm
import app.snagproof.ai.HybridAi
import app.snagproof.ai.Rewalk
import app.snagproof.ai.ItemCheck
import app.snagproof.ai.ItemDraft
import app.snagproof.ai.Prompts
import app.snagproof.ai.firebaseAISchema
import app.snagproof.android.Graph
import app.snagproof.data.PendingTask
import app.snagproof.data.RecheckBus
import app.snagproof.data.RecheckUpdate
import app.snagproof.data.tradeLabel
import app.snagproof.router.Action
import app.snagproof.router.Mode
import app.snagproof.router.Needs
import app.snagproof.router.SmartRouter
import app.snagproof.router.TaskId
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.SetOptions
import com.google.firebase.storage.FirebaseStorage
import com.google.firebase.storage.StorageMetadata
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/**
 * Runs queued cloud tasks when there is signal (PLAN §4.8):
 *  - T2: cloud rewrite of an item drafted without AI.
 *  - T4: upload the evidence frame, then verify item vs photo vs quote in the cloud.
 *  - T7: re-walk before/after check of a "fixed" claim, then T8 confirm, then the closure decision.
 * Idempotent per item and task via items/{i}.cloud_tasks.{task}.done_key.
 */
class CloudTaskWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result {
        val task = inputData.getString(K_TASK) ?: return Result.failure()
        val p = inputData.getString(K_PROJECT) ?: return Result.failure()
        val itemId = inputData.getString(K_ITEM) ?: return Result.failure()
        val walkId = inputData.getString(K_WALK) ?: return Result.failure()
        val path = inputData.getString(K_PATH) ?: return Result.failure()
        val quote = inputData.getString(K_QUOTE) ?: ""
        val key = PendingTask(task, p, itemId, walkId, path, quote).key

        if (Graph.debug.simulateOffline.value) return Result.retry()
        if (Graph.repo.auth.currentUser == null) return Result.retry()

        return try {
            val done = when (task) {
                "T2" -> rewrite(p, itemId, walkId, path)
                "T7" -> recheck(p, itemId, walkId, path, quote, key)
                else -> verify(p, itemId, walkId, path)
            }
            if (done) {
                Graph.queue.remove(key)
                if (task == "T2") Graph.enqueueCloud(PendingTask("T4", p, itemId, walkId, path))
                Result.success()
            } else if (runAttemptCount >= MAX_ATTEMPTS) {
                giveUp(p, itemId, task, key, "No answer from the cloud model")
            } else Result.retry()
        } catch (t: Throwable) {
            Log.w(TAG, "$key failed", t)
            if (runAttemptCount >= MAX_ATTEMPTS) giveUp(p, itemId, task, key, "${t.javaClass.simpleName}: ${t.message?.take(160)}") else Result.retry()
        }
    }

    /** Stop retrying, and say so on the item so the PM can see the cloud check didn't run. */
    private fun giveUp(p: String, itemId: String, task: String, key: String, why: String): Result {
        Graph.queue.remove(key)
        if (task == "T7") RecheckBus.put(RecheckUpdate(key, "queued", "Cloud check gave up: $why"))
        Graph.repo.itemRef(p, itemId).update(
            "cloud_tasks.$task", mapOf("failed_at" to FieldValue.serverTimestamp(), "error" to why),
        )
        return Result.failure()
    }

    private suspend fun uploadFrame(p: String, itemId: String, file: File): Pair<String, String?> {
        val gs = "projects/$p/items/$itemId/frame.jpg"
        val ref = FirebaseStorage.getInstance().reference.child(gs)
        ref.putFile(android.net.Uri.fromFile(file), StorageMetadata.Builder().setContentType("image/jpeg").build()).await()
        val url = runCatching { ref.downloadUrl.await().toString() }.getOrNull()
        return gs to url
    }

    private suspend fun verify(p: String, itemId: String, walkId: String, path: String): Boolean {
        val repo = Graph.repo
        val ref = repo.itemRef(p, itemId)
        val snap = ref.get().await()
        if (!snap.exists()) return false
        val file = File(path)
        val bytes = if (file.exists()) file.readBytes() else null
        val title = snap.getString("title") ?: ""
        val quote = snap.getString("quote") ?: ""
        val idem = sha256("T4|$itemId|$title|${bytes?.let { sha256(it) } ?: "noframe"}")
        @Suppress("UNCHECKED_CAST")
        val doneKey = ((snap.get("cloud_tasks") as? Map<String, Any?>)?.get("T4") as? Map<String, Any?>)?.get("done_key")
        if (doneKey == idem) return true

        // Media first: the frame goes to Storage before the verify call.
        if (bytes != null && snap.getString("evidence.frame_url") == null) {
            val (gs, url) = uploadFrame(p, itemId, file)
            ref.update(mapOf("evidence.frame_gs" to gs, "evidence.frame_url" to url, "updated_at" to FieldValue.serverTimestamp())).await()
        }
        val pointingFile = File(path.removeSuffix(".jpg") + "_pointing.jpg")
        val pointed = pointingFile.exists()
        val bmp = (if (pointed) BitmapFactory.decodeFile(pointingFile.path) else bytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }) ?: return true.also {
            ref.update("cloud_tasks.T4", mapOf("done_key" to idem, "at" to FieldValue.serverTimestamp(), "skipped" to "no frame"))
        }

        val trade = snap.getString("trade") ?: "general"
        val itemJson = buildJsonObject {
            put("title", title); put("description", snap.getString("description") ?: "")
            put("action", snap.getString("action") ?: ""); put("trade", "$trade (${tradeLabel(trade)})")
            put("room", snap.getString("room")); put("location_detail", snap.getString("location_detail"))
            put("severity", snap.getString("severity") ?: "cosmetic")
        }.toString()
        val prompt = Prompts.t4(quote, itemJson, pointed)
        val decision = Graph.route(TaskId.T4, Needs(image = 1), SmartRouter.estimateTokens(prompt.length, 1))
        if (decision.action != Action.CALL) return false

        var modelName = Graph.remote.modelCloudVision
        var r = Graph.ai.generate(TaskId.T4, decision.copy(mode = Mode.ONLY_IN_CLOUD), modelName, ItemCheck.firebaseAISchema(), ItemCheck.serializer(), prompt, bmp, 512)
        if (!r.ok && modelName != HybridAi.FALLBACK_CLOUD_MODEL) {
            Graph.repo.logCall(p, walkId, TaskId.T4, decision, r, false, itemId)
            modelName = HybridAi.FALLBACK_CLOUD_MODEL
            r = Graph.ai.generate(TaskId.T4, decision.copy(mode = Mode.ONLY_IN_CLOUD), modelName, ItemCheck.firebaseAISchema(), ItemCheck.serializer(), prompt, bmp, 512)
        }
        Graph.repo.logCall(p, walkId, TaskId.T4, decision, r, false, itemId)
        val check = r.value ?: return false

        val updates = mutableMapOf<String, Any?>(
            "verification" to mapOf(
                "consistent" to check.consistent,
                "frame_shows_defect" to check.frame_shows_defect,
                "issues" to check.issues,
                "suggested_fix" to check.suggested_fix,
                "note" to check.rationale,
                "model" to r.model,
                "inference_source" to "in_cloud",
                "latency_ms" to r.latencyMs,
                "at" to FieldValue.serverTimestamp(),
            ),
            "cloud_tasks.T4" to mapOf("done_key" to idem, "at" to FieldValue.serverTimestamp()),
            "updated_at" to FieldValue.serverTimestamp(),
        )
        if (!check.frame_shows_defect) {
            updates["status"] = "needs_review"; updates["review_reason"] = Prompts.REVIEW_NOT_IN_FRAME
        } else if (!check.consistent) {
            updates["status"] = "needs_review"
            updates["review_reason"] = check.issues.firstOrNull() ?: "The cloud check found a mismatch."
        }
        ref.update(updates).await()
        return true
    }

    /**
     * Re-walk check of a "fixed" claim: T7 compares the first-walk and re-walk photos in the cloud; if it looks fixed,
     * T8 takes an independent second look. decideClosure then writes items/{i}.closure (PLAN §4.4).
     */
    private suspend fun recheck(p: String, itemId: String, walkId: String, afterPath: String, quote: String, key: String): Boolean {
        val ref = Graph.repo.itemRef(p, itemId)
        val snap = ref.get().await()
        if (!snap.exists()) return true
        @Suppress("UNCHECKED_CAST")
        val prior = snap.get("closure") as? Map<String, Any?>
        if (prior?.get("rewalk_id") == walkId && prior["decision"] != null) return true

        val title = snap.getString("title") ?: ""
        val description = snap.getString("description") ?: ""
        val after = File(afterPath).takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) }
        val beforeLocal = snap.getString("evidence.local_path")?.takeIf { File(it).exists() }
        val beforeUrl = snap.getString("evidence.frame_url")
        val before = beforeLocal?.let { BitmapFactory.decodeFile(it) }
            ?: beforeUrl?.let { u -> runCatching { withContext(Dispatchers.IO) { URL(u).openStream().use { BitmapFactory.decodeStream(it) } } }.getOrNull() }
        if (after == null || before == null) {
            val why = if (after == null) "No re-walk photo" else "No first-walk photo to compare with"
            return closeOut(ref, walkId, quote, key, null, null, RecheckUpdate(key, "in_cloud", why, look = "unclear"), forceLook = "unclear")
        }

        val decision = Graph.route(TaskId.T7, Needs(image = 2), SmartRouter.estimateTokens(Prompts.t7(title, description).length, 2))
        if (decision.action != Action.CALL) {
            RecheckBus.put(RecheckUpdate(key, "queued", decision.explain)); return false
        }
        RecheckBus.put(RecheckUpdate(key, "checking", decision.explain))
        val cloud = decision.copy(mode = Mode.ONLY_IN_CLOUD)
        val models = listOf(Graph.remote.modelCloudCompare, Graph.remote.modelCloudVision, HybridAi.FALLBACK_CLOUD_MODEL).distinct()

        suspend fun <T : Any> ask(task: TaskId, prompt: String, schema: com.google.firebase.ai.type.JsonSchema<T>, ser: kotlinx.serialization.KSerializer<T>): AiResult<T>? {
            var last: AiResult<T>? = null
            for ((i, m) in models.withIndex()) {
                val d = if (i == 0) cloud else cloud.copy(explain = "${cloud.explain} (fallback model after an error)")
                val r = Graph.ai.generate(task, d, m, schema, ser, prompt, before, 512, more = listOf(after))
                Graph.repo.logCall(p, walkId, task, d, r, false, itemId)
                last = r
                if (r.ok) return r
                if (Graph.isOffline()) return null
            }
            return last
        }

        val r7 = ask(TaskId.T7, Prompts.t7(title, description), FixCheck.firebaseAISchema(), FixCheck.serializer())
        if (r7?.value == null && (Graph.isOffline() || runAttemptCount < 2)) {
            RecheckBus.put(RecheckUpdate(key, "queued", "No answer from the cloud yet: trying again")); return false
        }
        val look = Rewalk.normAnswer(r7?.value?.defect_still_present)
        var u = RecheckUpdate(key, "in_cloud", decision.explain, r7?.model ?: "", r7?.latencyMs ?: 0, look, r7?.value?.note)
        RecheckBus.put(u)
        var confirm: String? = null
        if (look == "no") {
            val r8 = ask(TaskId.T8, Prompts.t8(title, description), FixConfirm.firebaseAISchema(), FixConfirm.serializer())
            confirm = Rewalk.normAnswer(r8?.value?.shows_fixed)
            u = u.copy(confirm = confirm, confirmModel = r8?.model ?: "", confirmLatencyMs = r8?.latencyMs ?: 0)
        }
        return closeOut(ref, walkId, quote, key, look, confirm, u)
    }

    private suspend fun closeOut(
        ref: com.google.firebase.firestore.DocumentReference, walkId: String, quote: String, key: String,
        look: String?, confirm: String?, u: RecheckUpdate, forceLook: String? = null,
    ): Boolean {
        val l = look ?: forceLook
        val d = Rewalk.decideClosure("fixed", l, confirm)
        RecheckBus.put(u.copy(decision = d))
        ref.update(
            mapOf(
                "status" to d.status,
                "review_reason" to if (d.status == "needs_review") d.note else null,
                "closure" to mapOf(
                    "rewalk_id" to walkId,
                    "quote" to quote,
                    "voice_status" to "fixed",
                    "vision_status" to Rewalk.visionStatus(l),
                    "decision" to d.decision,
                    "note" to d.note,
                    "confirm" to confirm?.let { mapOf("shows_fixed" to it) },
                    "decided_at" to FieldValue.serverTimestamp(),
                ),
                "cloud_tasks.T7" to mapOf("done_key" to sha256("T7|${ref.id}|$walkId"), "at" to FieldValue.serverTimestamp()),
                "updated_at" to FieldValue.serverTimestamp(),
            ),
        ).await()
        return true
    }

    private suspend fun rewrite(p: String, itemId: String, walkId: String, path: String): Boolean {
        val ref = Graph.repo.itemRef(p, itemId)
        val snap = ref.get().await()
        if (!snap.exists()) return false
        if (snap.getBoolean("provisional") != true) return true
        val pointingFile = File(path.removeSuffix(".jpg") + "_pointing.jpg")
        val pointed = pointingFile.exists()
        val bmp = when {
            pointed -> BitmapFactory.decodeFile(pointingFile.path)
            File(path).exists() -> BitmapFactory.decodeFile(path)
            else -> null
        }
        val rooms = Graph.repo.project?.rooms ?: emptyList()
        val prompt = Prompts.t2(snap.getString("quote") ?: "", snap.getString("title") ?: "", snap.getString("room"), rooms, bmp != null, pointed)
        val decision = Graph.route(TaskId.T2, Needs(image = if (bmp != null) 1 else 0), SmartRouter.estimateTokens(prompt.length, if (bmp != null) 1 else 0))
        if (decision.action != Action.CALL) return false
        val cloudDecision = decision.copy(mode = Mode.ONLY_IN_CLOUD, explain = "Rewritten in the cloud once signal returned")
        val r = Graph.ai.generate(TaskId.T2, cloudDecision, Graph.remote.modelCloudText, ItemDraft.firebaseAISchema(), ItemDraft.serializer(), prompt, bmp)
        Graph.repo.logCall(p, walkId, TaskId.T2, cloudDecision, r, false, itemId)
        val d = r.value ?: return false
        ref.set(
            mapOf(
                "title" to d.title.take(60), "description" to d.description, "action" to d.action.take(80),
                "trade" to d.trade, "severity" to d.severity, "room" to (d.room ?: snap.getString("room")),
                "location_detail" to d.location_detail, "confidence" to d.confidence,
                "status" to if (d.confidence < 0.5) "needs_review" else "open",
                "review_reason" to if (d.confidence < 0.5) "Low confidence draft" else null,
                "provisional" to false,
                "provenance" to mapOf(
                    "drafted_by" to mapOf(
                        "inference_source" to r.source, "model" to r.model, "router_reason" to cloudDecision.reason.name,
                        "router_explain" to cloudDecision.explain, "latency_ms" to r.latencyMs,
                    ),
                ),
                "cloud_tasks" to mapOf("T2" to mapOf("done_key" to sha256("T2|$itemId"), "at" to FieldValue.serverTimestamp())),
                "updated_at" to FieldValue.serverTimestamp(),
            ),
            SetOptions.merge(),
        ).await()
        return true
    }

    companion object {
        const val TAG = "CloudTask"
        const val MAX_ATTEMPTS = 8
        const val K_TASK = "task"; const val K_PROJECT = "project"; const val K_ITEM = "item"
        const val K_WALK = "walk"; const val K_PATH = "path"; const val K_QUOTE = "quote"

        fun enqueue(ctx: Context, t: PendingTask, replace: Boolean = false) {
            val req = OneTimeWorkRequestBuilder<CloudTaskWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.LINEAR, 10, TimeUnit.SECONDS)
                .setInputData(workDataOf(K_TASK to t.task, K_PROJECT to t.projectId, K_ITEM to t.itemId, K_WALK to t.walkId, K_PATH to t.localPath, K_QUOTE to t.quote))
                .addTag("cloud")
                .build()
            WorkManager.getInstance(ctx).enqueueUniqueWork(t.key, if (replace) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP, req)
        }

        fun sha256(s: String): String = sha256(s.toByteArray())
        fun sha256(b: ByteArray): String = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }
    }
}
