package app.snagproof.capture

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.SystemClock
import android.util.Log
import androidx.camera.core.ImageProxy
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.snagproof.ai.AiResult
import app.snagproof.ai.ClosureDecision
import app.snagproof.ai.OpenItem
import app.snagproof.ai.Rewalk
import app.snagproof.ai.StatusMatch
import app.snagproof.ai.ItemDraft
import app.snagproof.ai.KeywordRules
import app.snagproof.ai.Precheck
import app.snagproof.ai.Prompts
import app.snagproof.ai.TurnLabel
import app.snagproof.ai.explainFor
import app.snagproof.ai.firebaseAISchema
import app.snagproof.android.Graph
import app.snagproof.data.PendingTask
import app.snagproof.data.RecheckBus
import app.snagproof.data.RecheckUpdate
import app.snagproof.data.Project
import app.snagproof.data.tradeLabel
import app.snagproof.router.Action
import app.snagproof.router.Needs
import app.snagproof.router.RouteDecision
import app.snagproof.router.SmartRouter
import app.snagproof.router.TaskId
import com.google.firebase.firestore.FieldValue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.put
import java.io.File

data class TranscriptLine(val text: String, val tag: String)

/** Where a call ran, for the InferencePill. */
data class PillInfo(val source: String, val latencyMs: Long, val explain: String, val model: String)

data class DraftCard(
    val itemId: String,
    val number: Int,
    val title: String,
    val trade: String,
    val room: String?,
    val severity: String,
    val status: String,
    val thumb: Bitmap?,
    val pill: PillInfo,
)

/** One re-walk check on the capture screen: T6 match, then (for "fixed") T7 before/after and T8 confirm. */
data class RecheckCard(
    val key: String,
    /** PendingTask key of the queued cloud check, when there is one. */
    val busKey: String?,
    val quote: String,
    val number: Int?,
    val title: String?,
    val claimed: String,
    val beforeLocal: String?,
    val beforeUrl: String?,
    val after: Bitmap?,
    val match: PillInfo,
    val look: PillInfo? = null,
    val confirm: PillInfo? = null,
    val lookAnswer: String? = null,
    val decision: ClosureDecision? = null,
) {
    /** Said fixed, but the cloud still sees the defect. */
    val falseFix: Boolean get() = decision?.note == Rewalk.REVIEW_FALSE_FIX
}

data class CaptureUi(
    val recording: Boolean = false,
    /** "First walk" or "Re-walk: check fixes". */
    val rewalk: Boolean = false,
    val openItems: List<OpenItem> = emptyList(),
    val loadingOpen: Boolean = false,
    val rechecks: List<RecheckCard> = emptyList(),
    val partial: String = "",
    val lines: List<TranscriptLine> = emptyList(),
    val room: String? = null,
    val cards: List<DraftCard> = emptyList(),
    val sttState: String = "",
    val working: Int = 0,
    val lastPill: PillInfo? = null,
    val walkId: String? = null,
    /** Live fingertip (normalised, upright frame) while the hand points; null otherwise. */
    val tip: Pair<Float, Float>? = null,
    val holding: Boolean = false,
    val frameAspect: Float = 0.75f,
    val handTracking: Boolean = false,
)

/**
 * The live walk pipeline: speech turn → T1 classify (hybrid) → evidence frame → T2 draft (hybrid, one image)
 * → optional T3 on-device pre-check → item saved → T4 cloud check queued.
 */
class CaptureViewModel : ViewModel() {
    val ring = FrameRing()
    private val _ui = MutableStateFlow(CaptureUi())
    val ui: StateFlow<CaptureUi> = _ui.asStateFlow()
    private val _announce = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val announce: SharedFlow<String> = _announce

    private val mutex = Mutex()
    private val hands by lazy { HandTracker(Graph.app).also { t -> _ui.update { it.copy(handTracking = t.enabled) } } }
    private val points = PointDetector()
    private var lastFrameMs = 0L
    private var walkStartMs = 0L
    private var prevText: String? = null
    private var itemCount = 0
    private var onDeviceCalls = 0
    private var cloudCalls = 0
    private var recheckCount = 0
    private val announced = mutableSetOf<String>()

    init {
        viewModelScope.launch { RecheckBus.updates.collect { applyRecheckUpdates(it) } }
    }

    private val repo get() = Graph.repo
    private val ai get() = Graph.ai

    /** CameraX analyzer thread: keep a downscaled frame every ~200 ms. */
    fun onFrame(proxy: ImageProxy) {
        try {
            val now = SystemClock.elapsedRealtime()
            if (now - lastFrameMs >= 200) {
                lastFrameMs = now
                val bmp = proxy.toBitmap()
                val f = FrameRing.encode(bmp, proxy.imageInfo.rotationDegrees, now) { up -> hands.detect(up, now) }
                ring.add(f)
                points.add(f.hand)
                val h = f.hand
                val pointing = h != null && h.pointingScore >= 0.6f
                _ui.update {
                    it.copy(tip = if (pointing) h!!.x to h.y else null, holding = points.current() != null,
                        frameAspect = f.width.toFloat() / f.height)
                }
            }
        } catch (t: Throwable) {
            Log.w(TAG, "frame", t)
        } finally {
            proxy.close()
        }
    }

    fun setPartial(s: String) = _ui.update { it.copy(partial = s) }
    fun setSttState(s: String) = _ui.update { it.copy(sttState = s) }
    fun setRoom(r: String?) = _ui.update { it.copy(room = r) }

    fun ensureWalk(): String? {
        val p = repo.project ?: return null
        _ui.value.walkId?.let { return it }
        walkStartMs = SystemClock.elapsedRealtime()
        val id = repo.startWalk(p.id, ai.modelState.value.name.lowercase(), if (_ui.value.rewalk) "rewalk" else "initial")
        _ui.update { it.copy(walkId = id, room = it.room ?: p.rooms.firstOrNull()) }
        return id
    }

    fun setRecording(on: Boolean) {
        if (on) ensureWalk()
        _ui.update { it.copy(recording = on) }
    }

    fun finishWalk() {
        val p = repo.project ?: return
        val w = _ui.value.walkId ?: return
        repo.endWalk(p.id, w, (SystemClock.elapsedRealtime() - walkStartMs) / 1000.0, itemCount, onDeviceCalls, cloudCalls)
        _ui.update { it.copy(recording = false) }
    }

    /** Switch between a first walk and a re-walk. A walk already started under the other kind is closed first. */
    fun setWalkKind(rewalk: Boolean) {
        if (_ui.value.rewalk == rewalk) return
        val wasRecording = _ui.value.recording
        if (_ui.value.walkId != null) {
            finishWalk()
            itemCount = 0; onDeviceCalls = 0; cloudCalls = 0; prevText = null
            _ui.update { it.copy(walkId = null, recording = wasRecording) }
        }
        _ui.update { it.copy(rewalk = rewalk) }
        if (rewalk) loadOpenItems()
    }

    fun loadOpenItems() {
        val p = repo.project ?: return
        _ui.update { it.copy(loadingOpen = true) }
        viewModelScope.launch {
            val items = runCatching { repo.openItems(p.id) }.getOrDefault(emptyList())
            _ui.update { it.copy(openItems = items, loadingOpen = false) }
        }
    }

    fun onTyped(text: String) {
        val now = SystemClock.elapsedRealtime()
        onUtterance(Utterance(text.trim(), now - 2000, now))
    }

    fun onUtterance(u: Utterance) {
        if (u.text.isBlank()) return
        viewModelScope.launch {
            _ui.update { it.copy(working = it.working + 1) }
            try {
                mutex.withLock { process(u) }
            } catch (t: Throwable) {
                Log.e(TAG, "pipeline failed", t)
            } finally {
                _ui.update { it.copy(working = it.working - 1) }
            }
        }
    }

    private fun count(r: AiResult<*>?) {
        when (r?.source) { "on_device" -> onDeviceCalls++; "in_cloud" -> cloudCalls++ }
    }

    private suspend fun process(u: Utterance) {
        val p = repo.project ?: return
        val walkId = ensureWalk() ?: return
        val offline = Graph.isOffline()
        val room = _ui.value.room

        // T1: classify the turn.
        val rewalk = _ui.value.rewalk
        val prompt1 = Prompts.t1(u.text, prevText, p.rooms, room, rewalk)
        val d1 = Graph.route(TaskId.T1, Needs(), SmartRouter.estimateTokens(prompt1.length))
        var r1: AiResult<TurnLabel>? = null
        if (d1.action == Action.CALL) {
            r1 = ai.generate(TaskId.T1, d1, Graph.remote.modelCloudText, TurnLabel.firebaseAISchema(), TurnLabel.serializer(), prompt1, null, 160)
            count(r1)
        }
        repo.logCall(p.id, walkId, TaskId.T1, d1.explainFor(r1), r1, offline)
        val label = r1?.value?.let { sanitize(it) } ?: KeywordRules.classify(u.text, p.rooms).also {
            if (r1 != null) repo.logCall(p.id, walkId, TaskId.T1, d1.copy(action = Action.FALLBACK_RULES, explain = "Model call failed: keyword rules"), null, offline)
        }
        val t1Pill = PillInfo(r1?.takeIf { it.ok }?.source ?: "rules", r1?.takeIf { it.ok }?.latencyMs ?: 0, d1.explainFor(r1).explain, r1?.takeIf { it.ok }?.model ?: "keyword rules")

        val matchedRoom = label.room?.let { r -> p.rooms.firstOrNull { it.equals(r, true) } ?: KeywordRules.matchRoom(r, p.rooms) }
        if (matchedRoom != null && (label.kind == "location" || label.kind == "defect")) setRoom(matchedRoom)
        val tag = when (label.kind) {
            "location" -> "Room: ${matchedRoom ?: label.room ?: "?"}"
            "defect" -> "Defect"
            "status_update" -> "Status: ${label.claimed ?: "unclear"}"
            else -> "Other"
        }
        _ui.update { it.copy(lines = (it.lines + TranscriptLine(u.text, tag)).takeLast(30), lastPill = t1Pill) }
        prevText = u.text

        if (rewalk && (label.kind == "status_update" || label.claimed != null)) {
            recheck(p, walkId, u, label, offline)
            return
        }
        if (label.kind == "defect") {
            val defects = label.defects.filter { it.isNotBlank() }.ifEmpty { listOf(u.text) }.take(2)
            for (defect in defects) draftItem(p, walkId, u, defect, _ui.value.room, offline)
        }
    }

    /** Re-walk: which open item is this sentence about (T6), and does the photo agree with "it's fixed" (T7, T8)? */
    private suspend fun recheck(p: Project, walkId: String, u: Utterance, label: TurnLabel, offline: Boolean) {
        val key = "r${++recheckCount}"
        val frame = ring.sharpest(u.startMs - 500, SystemClock.elapsedRealtime())
        val afterBmp = withContext(Dispatchers.Default) { frame?.bitmap() }
        val open = _ui.value.openItems.ifEmpty {
            runCatching { repo.openItems(p.id) }.getOrDefault(emptyList()).also { items -> _ui.update { it.copy(openItems = items) } }
        }
        var card = RecheckCard(
            key, null, u.text, null, null, Rewalk.normClaim(label.claimed), null, null, afterBmp?.let { thumb(it) },
            match = PillInfo("checking", 0, "Matching to an open item", ""),
        )
        fun show(c: RecheckCard) { card = c; _ui.update { s -> s.copy(rechecks = (listOf(c) + s.rechecks.filterNot { it.key == c.key }).take(20)) } }
        show(card)

        // T6: match the sentence to one open item (text only; on device first).
        val itemsJson = buildJsonArray {
            open.take(25).forEach { i ->
                addJsonObject { put("number", i.number); put("title", i.title); put("room", i.room); put("location_detail", i.locationDetail) }
            }
        }.toString()
        val prompt6 = Prompts.t6(u.text, _ui.value.room, itemsJson)
        val d6 = Graph.route(TaskId.T6, Needs(), SmartRouter.estimateTokens(prompt6.length))
        var r6: AiResult<StatusMatch>? = null
        if (open.isNotEmpty() && d6.action == Action.CALL) {
            r6 = ai.generate(TaskId.T6, d6, Graph.remote.modelCloudText, StatusMatch.firebaseAISchema(), StatusMatch.serializer(), prompt6, null, 96)
            count(r6)
            repo.logCall(p.id, walkId, TaskId.T6, d6.explainFor(r6), r6, offline)
        }
        val byModel = r6?.value
        val rulesDecision = d6.copy(
            action = Action.FALLBACK_RULES, mode = null,
            explain = if (r6 != null) "Model call failed: matched by keywords" else "${d6.explain}: matched by keywords",
        )
        if (byModel == null) repo.logCall(p.id, walkId, TaskId.T6, rulesDecision, null, offline)
        val m = byModel ?: Rewalk.matchByWords(u.text, open, label.claimed)
        val claimed = Rewalk.normClaim(m.claimed)
        val item = Rewalk.pick(m, open, Graph.remote.rewalkMatchMinConf)
        val matchPill = if (byModel != null) PillInfo(r6!!.source, r6.latencyMs, d6.explainFor(r6).explain, r6.model)
        else PillInfo("rules", 0, rulesDecision.explain, "keyword rules")
        show(card.copy(match = matchPill, claimed = claimed, number = item?.number, title = item?.title,
            beforeLocal = item?.beforeLocal, beforeUrl = item?.beforeUrl))
        _ui.update { it.copy(lastPill = matchPill) }

        if (item == null) {
            show(card.copy(decision = ClosureDecision("not_matched", "", "No open item matched these words.")))
            return
        }
        if (claimed != "fixed") {
            // Only a "fixed" claim needs a photo check.
            val d = Rewalk.decideClosure(claimed, null, null)
            show(card.copy(decision = d))
            repo.itemRef(p.id, item.id).update(
                mapOf(
                    "status" to d.status,
                    "review_reason" to if (d.status == "needs_review") d.note else null,
                    "closure" to mapOf(
                        "rewalk_id" to walkId, "quote" to u.text, "voice_status" to claimed, "vision_status" to Rewalk.visionStatus(null),
                        "decision" to d.decision, "note" to d.note, "confirm" to null, "decided_at" to FieldValue.serverTimestamp(),
                    ),
                    "updated_at" to FieldValue.serverTimestamp(),
                ),
            ).addOnFailureListener { Log.w(TAG, "closure write failed", it) }
            _announce.tryEmit("Item ${item.number}: ${d.note}")
            return
        }

        // Said fixed: the after frame goes to disk, and the cloud compares it with the first-walk photo.
        val afterFile = File(Graph.app.filesDir, "rewalk/${walkId}_${item.id}.jpg")
        if (frame != null) withContext(Dispatchers.IO) { afterFile.parentFile?.mkdirs(); afterFile.writeBytes(frame.jpeg) }
        val task = PendingTask("T7", p.id, item.id, walkId, afterFile.absolutePath, u.text)
        val d7 = Graph.route(TaskId.T7, Needs(image = 2), SmartRouter.estimateTokens(Prompts.t7(item.title, item.description).length, 2))
        val lookPill = if (d7.action == Action.CALL) PillInfo("checking", 0, d7.explain, Graph.remote.modelCloudCompare)
        else PillInfo("queued", 0, d7.explain, Graph.remote.modelCloudCompare)
        show(card.copy(busKey = task.key, look = lookPill))
        Graph.enqueueCloud(task)
        RecheckBus.updates.value[task.key]?.let { applyRecheckUpdates(mapOf(task.key to it)) }
        _announce.tryEmit("Item ${item.number}: said fixed. Checking the photos in the cloud.")
    }

    /** Worker progress (T7, T8, decision) onto the re-walk cards; announces a caught false fix once. */
    private fun applyRecheckUpdates(m: Map<String, RecheckUpdate>) {
        val caught = mutableListOf<Int>()
        _ui.update { s ->
            s.copy(rechecks = s.rechecks.map { c ->
                val u = c.busKey?.let { m[it] } ?: return@map c
                val next = c.copy(
                    look = PillInfo(u.lookSource, u.lookLatencyMs, u.lookExplain, u.lookModel),
                    lookAnswer = u.look,
                    confirm = u.confirm?.let { PillInfo("in_cloud", u.confirmLatencyMs, "Second look before sign-off: ${it}", u.confirmModel) },
                    decision = u.decision ?: c.decision,
                )
                if (next.falseFix && announced.add(c.key)) next.number?.let { caught += it }
                next
            })
        }
        caught.forEach { _announce.tryEmit("Item $it: marked fixed but still visible") }
    }

    private fun sanitize(l: TurnLabel): TurnLabel {
        val kind = l.kind.lowercase().takeIf { it in setOf("location", "defect", "status_update", "other") } ?: "other"
        return l.copy(kind = kind, defects = l.defects.map { it.take(80) }.take(3))
    }

    private suspend fun draftItem(p: Project, walkId: String, u: Utterance, defect: String, room: String?, offline: Boolean) {
        val now = SystemClock.elapsedRealtime()
        // Pointed: sharpest frame inside the hold, with the fingertip tracked on that frame. Else voice-only.
        val hold = points.pairWith(u.startMs, u.endMs)
        val pointedFrame = hold?.let { h -> ring.between(h.startMs, h.endMs + 200).filter { it.hand != null }.maxByOrNull { it.sharpness } }
        val frame = pointedFrame ?: ring.sharpest(u.endMs - 1500, now)
        val pointer = pointedFrame?.hand?.let { it.x to it.y }
        val raw = withContext(Dispatchers.Default) { frame?.bitmap() }
        val bmp = if (raw != null && pointer != null) withContext(Dispatchers.Default) { drawPointer(raw, pointer.first, pointer.second) } else raw
        val ref = repo.newItemRef(p.id)
        val number = repo.nextNumber(p.id)
        val file = File(Graph.app.filesDir, "evidence/${ref.id}.jpg")
        val pointingFile = File(Graph.app.filesDir, "evidence/${ref.id}_pointing.jpg")
        if (frame != null) withContext(Dispatchers.IO) {
            file.parentFile?.mkdirs(); file.writeBytes(frame.jpeg)
            if (pointer != null && bmp != null) pointingFile.outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 88, it) }
        }
        val images = if (bmp != null) 1 else 0

        // T2: draft the item (one image + text).
        val prompt2 = Prompts.t2(u.text, defect, room, p.rooms, bmp != null, pointed = pointer != null)
        val d2 = Graph.route(TaskId.T2, Needs(image = images), SmartRouter.estimateTokens(prompt2.length, images))
        var r2: AiResult<ItemDraft>? = null
        if (d2.action == Action.CALL) {
            r2 = ai.generate(TaskId.T2, d2, Graph.remote.modelCloudText, ItemDraft.firebaseAISchema(), ItemDraft.serializer(), prompt2, bmp, 256)
            count(r2)
        }
        val d2e = d2.explainFor(r2)
        repo.logCall(p.id, walkId, TaskId.T2, d2e, r2, offline, ref.id)
        val aiDraft = r2?.value?.let { cleanDraft(it, p.rooms, room) }
        val provisional = aiDraft == null
        val draft = aiDraft ?: KeywordRules.provisionalDraft(defect, room)
        val source = if (provisional) "rules" else r2!!.source
        val pill = PillInfo(source, r2?.latencyMs ?: 0, if (provisional) d2.explain.let { if (d2.action == Action.CALL) "Model call failed: drafted without AI" else it } else d2e.explain, if (provisional) "keyword rules" else r2!!.model)

        // T3: optional on-device photo pre-check (flag only).
        var precheck: Map<String, Any?>? = null
        if (!provisional && bmp != null) {
            val prompt3 = Prompts.t3(draft.title, draft.description, pointed = pointer != null)
            val d3 = Graph.route(TaskId.T3, Needs(image = 1), SmartRouter.estimateTokens(prompt3.length, 1))
            if (d3.action == Action.CALL) {
                val r3 = ai.generate(TaskId.T3, d3, Graph.remote.modelCloudText, Precheck.firebaseAISchema(), Precheck.serializer(), prompt3, bmp, 64)
                count(r3)
                repo.logCall(p.id, walkId, TaskId.T3, d3.explainFor(r3), r3, offline, ref.id)
                r3.value?.let { pc ->
                    precheck = mapOf("frame_shows_defect" to pc.frame_shows_defect, "issue" to pc.issue, "inference_source" to r3.source, "at" to FieldValue.serverTimestamp())
                }
            }
        }
        val precheckFlag = precheck?.get("frame_shows_defect") == false
        val reviewReason = when {
            provisional -> Prompts.REVIEW_NO_AI
            precheckFlag -> "Checked on device: ${precheck?.get("issue") ?: "the photo may not show it"}"
            draft.confidence < 0.5 -> "Low confidence draft"
            else -> null
        }
        val status = if (reviewReason != null) "needs_review" else "open"
        val startS = (u.startMs - walkStartMs) / 1000.0
        val endS = (u.endMs - walkStartMs) / 1000.0

        ref.set(
            mapOf(
                "number" to number,
                "local_number" to number,
                "origin_walk_id" to walkId,
                "title" to draft.title,
                "description" to draft.description,
                "action" to draft.action,
                "trade" to draft.trade,
                "room" to (draft.room ?: room),
                "location_detail" to draft.location_detail,
                "severity" to draft.severity,
                "status" to status,
                "review_reason" to reviewReason,
                "quote" to u.text,
                "quote_start_s" to startS,
                "quote_end_s" to endS,
                "video_start_s" to startS,
                "video_end_s" to endS,
                "confidence" to draft.confidence,
                "provisional" to provisional,
                "evidence" to mapOf(
                    "frame_gs" to null,
                    "frame_url" to null,
                    "t" to frame?.let { (it.tMs - walkStartMs) / 1000.0 },
                    "w" to frame?.width, "h" to frame?.height,
                    "pointer" to pointer?.let { mapOf("x" to it.first, "y" to it.second) },
                    "grounding" to if (pointer != null) "pointed_only" else "none",
                    "hold_s" to hold?.let { it.durationMs / 1000.0 },
                    "local_path" to if (frame != null) file.absolutePath else null,
                    "local_pointing_path" to if (pointer != null) pointingFile.absolutePath else null,
                ),
                "precheck" to precheck,
                "verification" to null,
                "provenance" to mapOf(
                    "drafted_by" to mapOf(
                        "inference_source" to source,
                        "model" to pill.model,
                        "router_reason" to d2.reason.name,
                        "router_explain" to pill.explain,
                        "latency_ms" to (r2?.latencyMs ?: 0L),
                    ),
                    "offline" to offline,
                    "capture_source_kind" to "phone_camera",
                    "platform" to "android",
                    "frame_t" to frame?.let { (it.tMs - walkStartMs) / 1000.0 },
                    "quote_span" to listOf(startS, endS),
                ),
                "cloud_tasks" to emptyMap<String, Any>(),
                "created_at" to FieldValue.serverTimestamp(),
                "updated_at" to FieldValue.serverTimestamp(),
            ),
        ).addOnFailureListener { Log.w(TAG, "item write failed", it) }
        itemCount++

        // Cloud work: T2 rewrite first when drafted without AI, then T4 verify.
        Graph.enqueueCloud(PendingTask(if (provisional) "T2" else "T4", p.id, ref.id, walkId, file.absolutePath))

        val card = DraftCard(ref.id, number, draft.title, draft.trade, draft.room ?: room, draft.severity, status, bmp?.let { thumb(it) }, pill)
        _ui.update { it.copy(cards = (listOf(card) + it.cards).take(20), lastPill = pill) }
        val where = when (source) { "on_device" -> "drafted on device"; "in_cloud" -> "drafted in the cloud"; else -> "drafted without AI" }
        _announce.tryEmit("Item $number, ${tradeLabel(draft.trade)}, ${draft.room ?: room ?: ""}, ${draft.title}, $where")
    }

    private fun cleanDraft(d: ItemDraft, rooms: List<String>, room: String?): ItemDraft {
        val trade = d.trade.lowercase().takeIf { it in app.snagproof.data.TRADES } ?: "general"
        val sev = d.severity.lowercase().takeIf { it in setOf("cosmetic", "functional", "safety") } ?: "cosmetic"
        val r = d.room?.let { x -> rooms.firstOrNull { it.equals(x, true) } } ?: room
        val desc = d.description.replace(Regex("""(?i)\b(in|on) the (photo|image|video|picture)\b,?"""), "").trim()
        return d.copy(
            title = collapse(d.title).take(60), description = collapse(desc).take(240), action = collapse(d.action).take(80),
            trade = trade, severity = sev, room = r, confidence = d.confidence.coerceIn(0.0, 1.0),
        )
    }

    /** Ported stutter collapse: "the the wall" → "the wall". */
    private fun collapse(s: String) = s.replace(Regex("""\b(\w+)( \1\b)+""", RegexOption.IGNORE_CASE), "$1").trim()

    private fun thumb(b: Bitmap): Bitmap {
        val s = 256f / maxOf(b.width, b.height)
        return if (s >= 1f) b else Bitmap.createScaledBitmap(b, (b.width * s).toInt(), (b.height * s).toInt(), true)
    }

    override fun onCleared() {
        if (_ui.value.handTracking) hands.close()
    }

    companion object {
        const val TAG = "Capture"
    }
}
