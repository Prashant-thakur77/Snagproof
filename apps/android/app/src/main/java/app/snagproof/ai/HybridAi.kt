@file:OptIn(PublicPreviewAPI::class)

package app.snagproof.ai

import android.graphics.Bitmap
import android.util.Log
import app.snagproof.router.Mode
import app.snagproof.router.ModelState
import app.snagproof.router.RouteDecision
import app.snagproof.router.TaskId
import com.google.firebase.Firebase
import com.google.firebase.app
import com.google.firebase.ai.DownloadStatus
import com.google.firebase.ai.FirebaseAI
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.OnDeviceModelOption
import com.google.firebase.ai.OnDeviceModelStatus
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.JsonSchema
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlin.math.ceil
import kotlin.math.min

/** What one model call produced, with everything the modelCalls log and the pill need. */
data class AiResult<T>(
    val value: T?,
    /** "on_device", "in_cloud" or "rules". */
    val source: String,
    val model: String,
    val latencyMs: Long,
    val tokensIn: Int,
    val tokensOut: Int,
    val ok: Boolean,
    val errorCode: String? = null,
    val errorMessage: String? = null,
) {
    val estCostUsd: Double get() = Pricing.cost(source, model, tokensIn, tokensOut)
}

object Pricing {
    /** USD per 1M tokens (in, out), dated 2026-11-30 (PLAN §4.3). On-device and rules cost nothing. */
    private val PRICES = mapOf(
        "gemini-3.5-flash-lite" to (0.30 to 2.50),
        "gemini-3.8-flash" to (0.75 to 3.75),
        "gemini-4-hydrogen" to (1.5 to 7.5),
    )

    fun cost(source: String, model: String, tokensIn: Int, tokensOut: Int): Double {
        if (source != "in_cloud") return 0.0
        val (pin, pout) = PRICES[model] ?: (0.75 to 3.75)
        return (tokensIn * pin + tokensOut * pout) / 1_000_000.0
    }
}

/** Download / status for the on-device model card. */
sealed interface ModelProgress {
    data object Checking : ModelProgress
    data class Status(val state: ModelState) : ModelProgress
    data class Downloading(val bytes: Long) : ModelProgress
    data object WarmingUp : ModelProgress
    data object Ready : ModelProgress
    data class Failed(val message: String) : ModelProgress
}

/**
 * Firebase AI Logic hybrid inference. One GenerativeModel per (cloud model, mode); the router picks the mode.
 * Backend: Agent Platform (location "global").
 */
class HybridAi {

    private val ai: FirebaseAI by lazy {
        Firebase.ai(Firebase.app, GenerativeBackend.agentPlatform("global"), true)
    }
    private val models = mutableMapOf<String, GenerativeModel>()

    private val _modelState = MutableStateFlow(ModelState.UNAVAILABLE)
    val modelState: StateFlow<ModelState> = _modelState.asStateFlow()

    private val _progress = MutableStateFlow<ModelProgress>(ModelProgress.Checking)
    val progress: StateFlow<ModelProgress> = _progress.asStateFlow()

    @Volatile var backoffUntilMs: Long? = null
        private set
    private var busyStreak = 0

    private val json = Json { ignoreUnknownKeys = true; isLenient = true; coerceInputValues = true; explicitNulls = false }

    fun model(cloudModel: String, mode: Mode, maxOut: Int = 256): GenerativeModel = synchronized(models) {
        models.getOrPut("$cloudModel|$mode|$maxOut") {
            ai.generativeModel(
                modelName = cloudModel,
                generationConfig = generationConfig { maxOutputTokens = 1024; temperature = 0.2f },
                onDeviceConfig = OnDeviceConfig(
                    mode = mode.toInferenceMode(),
                    maxOutputTokens = maxOut,
                    modelOption = OnDeviceModelOption.STABLE,
                ),
            )
        }
    }

    /** checkStatus() on the on-device extension; UNAVAILABLE if the extension is missing or throws. */
    suspend fun refreshStatus(cloudModel: String): ModelState {
        val st = try {
            val ext = model(cloudModel, Mode.PREFER_ON_DEVICE).onDeviceExtension
            when (ext?.checkStatus()) {
                OnDeviceModelStatus.AVAILABLE -> ModelState.AVAILABLE
                OnDeviceModelStatus.DOWNLOADABLE -> ModelState.DOWNLOADABLE
                OnDeviceModelStatus.DOWNLOADING -> ModelState.DOWNLOADING
                else -> ModelState.UNAVAILABLE
            }
        } catch (t: Throwable) {
            Log.w(TAG, "checkStatus failed", t)
            ModelState.UNAVAILABLE
        }
        if (!(st == ModelState.AVAILABLE && _modelState.value == ModelState.BUSY)) _modelState.value = st
        if (_progress.value !is ModelProgress.Downloading && _progress.value !is ModelProgress.WarmingUp) {
            _progress.value = if (st == ModelState.AVAILABLE) ModelProgress.Ready else ModelProgress.Status(st)
        }
        return st
    }

    /** download() then warmUp(), reporting progress for the ModelStatusCard. */
    suspend fun downloadAndWarm(cloudModel: String) {
        val ext = model(cloudModel, Mode.PREFER_ON_DEVICE).onDeviceExtension ?: run {
            _progress.value = ModelProgress.Status(ModelState.UNAVAILABLE); return
        }
        try {
            if (ext.checkStatus() != OnDeviceModelStatus.AVAILABLE) {
                ext.download().collect { s ->
                    when (s) {
                        is DownloadStatus.DownloadInProgress -> _progress.value = ModelProgress.Downloading(s.totalBytesDownloaded)
                        is DownloadStatus.DownloadFailed -> _progress.value = ModelProgress.Failed(s.exception.message ?: "Download failed")
                        else -> _progress.value = ModelProgress.Downloading(0)
                    }
                }
            }
            warmUp(cloudModel)
        } catch (t: Throwable) {
            _progress.value = ModelProgress.Failed(t.message ?: "Download failed")
        }
        refreshStatus(cloudModel)
    }

    suspend fun warmUp(cloudModel: String) {
        val ext = model(cloudModel, Mode.PREFER_ON_DEVICE).onDeviceExtension ?: return
        try {
            if (ext.checkStatus() == OnDeviceModelStatus.AVAILABLE) {
                _progress.value = ModelProgress.WarmingUp
                ext.warmUp()
                _progress.value = ModelProgress.Ready
                _modelState.value = ModelState.AVAILABLE
            }
        } catch (t: Throwable) {
            Log.w(TAG, "warmUp failed", t)
            _progress.value = ModelProgress.Ready
        }
    }

    /**
     * Structured generation through the hybrid model. Uses generateObject with the KSP schema; if structured
     * decoding fails, retries once as JSON-in-text and parses it with kotlinx.serialization.
     */
    suspend fun <T : Any> generate(
        task: TaskId,
        decision: RouteDecision,
        cloudModel: String,
        schema: JsonSchema<T>,
        serializer: KSerializer<T>,
        prompt: String,
        image: Bitmap? = null,
        maxOut: Int = 256,
        /** Further photos after `image` (T7/T8 send before + after); cloud only. */
        more: List<Bitmap> = emptyList(),
    ): AiResult<T> {
        val mode = decision.mode ?: Mode.PREFER_ON_DEVICE
        val m = model(cloudModel, mode, maxOut)
        val input = buildContent(prompt, image, more)
        val estIn = ceil(prompt.length / 4.0).toInt() + 1000 * ((if (image != null) 1 else 0) + more.size)
        val t0 = System.nanoTime()
        return try {
            val resp = m.generateObject(schema, input)
            val ms = (System.nanoTime() - t0) / 1_000_000
            val r = resp.response
            val value = resp.getObject(0)
            onSuccess()
            result(value, r.inferenceSource, cloudModel, ms, estIn, r.usageMetadata?.promptTokenCount, r.usageMetadata?.candidatesTokenCount, r.text)
        } catch (t: Throwable) {
            Log.w(TAG, "$task generateObject failed (${t.javaClass.simpleName}): ${t.message}")
            onError(t)
            if (isNotFound(t) || isOnDeviceUnavailable(t) || isBusy(t)) return failure(t, mode, cloudModel, t0, estIn)
            try {
                val resp = m.generateContent(buildContent("$prompt\nReturn one JSON object only.", image, more))
                val ms = (System.nanoTime() - t0) / 1_000_000
                val text = resp.text.orEmpty()
                val obj = json.decodeFromString(serializer, extractJson(text))
                result(obj, resp.inferenceSource, cloudModel, ms, estIn, resp.usageMetadata?.promptTokenCount, resp.usageMetadata?.candidatesTokenCount, text)
            } catch (t2: Throwable) {
                Log.w(TAG, "$task text fallback failed: ${t2.message}")
                onError(t2)
                failure(t2, mode, cloudModel, t0, estIn)
            }
        }
    }

    private fun buildContent(text: String, image: Bitmap?, more: List<Bitmap> = emptyList()): Content {
        val b = Content.Builder()
        if (image != null) b.image(image)
        more.forEach { b.image(it) }
        b.text(text)
        return b.build()
    }

    private fun <T> result(
        value: T?, src: InferenceSource?, cloudModel: String, ms: Long, estIn: Int, tin: Int?, tout: Int?, text: String?,
    ): AiResult<T> {
        val onDevice = src == InferenceSource.ON_DEVICE
        val estOut = ceil((text?.length ?: 60) / 4.0).toInt()
        return AiResult(
            value = value,
            source = if (onDevice) "on_device" else "in_cloud",
            model = if (onDevice) MODEL_ON_DEVICE else cloudModel,
            latencyMs = ms,
            tokensIn = if (onDevice) estIn else (tin?.takeIf { it > 0 } ?: estIn),
            tokensOut = if (onDevice) estOut else (tout ?: estOut),
            ok = value != null,
            errorCode = if (value == null) "EMPTY" else null,
        )
    }

    private fun <T> failure(t: Throwable, mode: Mode, cloudModel: String, t0: Long, estIn: Int) = AiResult<T>(
        value = null,
        source = if (mode == Mode.ONLY_ON_DEVICE) "on_device" else "in_cloud",
        model = if (mode == Mode.ONLY_ON_DEVICE) MODEL_ON_DEVICE else cloudModel,
        latencyMs = (System.nanoTime() - t0) / 1_000_000,
        tokensIn = estIn,
        tokensOut = 0,
        ok = false,
        errorCode = errorCode(t),
        errorMessage = t.message?.take(300),
    )

    private fun onSuccess() {
        busyStreak = 0
        if (_modelState.value == ModelState.BUSY) _modelState.value = ModelState.AVAILABLE
    }

    private fun onError(t: Throwable) {
        if (isBusy(t)) {
            busyStreak++
            val delay = min(60_000L, 1000L shl min(busyStreak, 6)) // 2, 4, 8, 16 ... capped at 60 s
            backoffUntilMs = System.currentTimeMillis() + delay
            _modelState.value = ModelState.BUSY
        }
    }

    companion object {
        const val TAG = "SnagAI"
        const val MODEL_ON_DEVICE = "Gemini Nano"
        const val FALLBACK_CLOUD_MODEL = "gemini-3.5-flash-lite"

        fun isBusy(t: Throwable): Boolean = chain(t).any { (it.message ?: "").contains("BUSY", ignoreCase = false) }
        fun isNotFound(t: Throwable): Boolean = chain(t).any {
            val m = it.message ?: ""
            m.contains("404") || m.contains("NOT_FOUND") || m.contains("not found", ignoreCase = true)
        }
        fun isOnDeviceUnavailable(t: Throwable): Boolean = chain(t).any { it.javaClass.simpleName.contains("OnDeviceNotAvailable") }

        fun errorCode(t: Throwable): String = when {
            isBusy(t) -> "BUSY"
            isNotFound(t) -> "NOT_FOUND"
            isOnDeviceUnavailable(t) -> "ON_DEVICE_UNAVAILABLE"
            else -> t.javaClass.simpleName.ifBlank { "ERROR" }
        }

        private fun chain(t: Throwable): Sequence<Throwable> = generateSequence(t) { it.cause }.take(6)

        fun extractJson(text: String): String {
            val s = text.indexOf('{'); val e = text.lastIndexOf('}')
            return if (s >= 0 && e > s) text.substring(s, e + 1) else text
        }
    }
}

/** The router's words, corrected when the SDK fell back to the cloud on its own. */
fun RouteDecision.explainFor(r: AiResult<*>?): RouteDecision = when {
    r == null -> this
    !r.ok -> copy(explain = "$explain (call failed: ${r.errorCode})")
    r.source == "in_cloud" && mode == Mode.PREFER_ON_DEVICE && reason == app.snagproof.router.ReasonCode.POLICY ->
        copy(explain = "On-device model didn't answer: used the cloud")
    else -> this
}

fun Mode.toInferenceMode(): InferenceMode = when (this) {
    Mode.PREFER_ON_DEVICE -> InferenceMode.PREFER_ON_DEVICE
    Mode.ONLY_ON_DEVICE -> InferenceMode.ONLY_ON_DEVICE
    Mode.PREFER_IN_CLOUD -> InferenceMode.PREFER_IN_CLOUD
    Mode.ONLY_IN_CLOUD -> InferenceMode.ONLY_IN_CLOUD
}

