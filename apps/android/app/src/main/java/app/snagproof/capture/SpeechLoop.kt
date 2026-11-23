package app.snagproof.capture

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log

data class Utterance(val text: String, val startMs: Long, val endMs: Long)

/**
 * Continuous speech recognition: on-device recogniser when available (API 31), else the regular recogniser
 * with EXTRA_PREFER_OFFLINE. Restarts after every utterance. Main thread only.
 */
class SpeechLoop(
    private val context: Context,
    private val onPartial: (String) -> Unit,
    private val onFinal: (Utterance) -> Unit,
    private val onState: (String) -> Unit,
) {
    private val main = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var running = false
    private var speechStart = 0L
    private var speechEnd = 0L
    var engine: String = "none"; private set

    val available: Boolean get() = SpeechRecognizer.isOnDeviceRecognitionAvailable(context) || SpeechRecognizer.isRecognitionAvailable(context)

    fun start() {
        if (running) return
        running = true
        val onDevice = SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        recognizer = when {
            onDevice -> { engine = "on_device"; SpeechRecognizer.createOnDeviceSpeechRecognizer(context) }
            SpeechRecognizer.isRecognitionAvailable(context) -> { engine = "system_prefer_offline"; SpeechRecognizer.createSpeechRecognizer(context) }
            else -> { running = false; onState("Speech recognition isn't available on this phone. Type instead."); return }
        }
        recognizer?.setRecognitionListener(listener)
        onState(if (onDevice) "Listening on this device" else "Listening")
        listen()
    }

    fun stop() {
        running = false
        main.removeCallbacksAndMessages(null)
        runCatching { recognizer?.cancel() }
        runCatching { recognizer?.destroy() }
        recognizer = null
    }

    private fun listen() {
        if (!running) return
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L)
        }
        speechStart = 0L; speechEnd = 0L
        runCatching { recognizer?.startListening(intent) }.onFailure { Log.w(TAG, "startListening", it); restart(800) }
    }

    private fun restart(delayMs: Long) {
        if (!running) return
        main.postDelayed({ runCatching { recognizer?.cancel() }; listen() }, delayMs)
    }

    /** The on-device English pack is missing: ask for it (API 33+) and keep going with the regular recogniser. */
    private fun fallBackFromOnDevice() {
        if (engine != "on_device" || !SpeechRecognizer.isRecognitionAvailable(context)) {
            onState("English speech model isn't on this phone yet. Type instead."); restart(4000); return
        }
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            runCatching { recognizer?.triggerModelDownload(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US")) }
        }
        runCatching { recognizer?.destroy() }
        engine = "system_prefer_offline"
        recognizer = SpeechRecognizer.createSpeechRecognizer(context).also { it.setRecognitionListener(listener) }
        onState("Listening (on-device speech pack downloading)")
        restart(300)
    }

    private val listener: RecognitionListener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() { speechStart = SystemClock.elapsedRealtime() }
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() { speechEnd = SystemClock.elapsedRealtime() }
        override fun onPartialResults(partialResults: Bundle?) {
            partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let(onPartial)
        }
        override fun onEvent(eventType: Int, params: Bundle?) {}
        override fun onResults(results: Bundle?) {
            val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
            val now = SystemClock.elapsedRealtime()
            if (text.isNotEmpty()) {
                val end = if (speechEnd > 0) speechEnd else now
                val start = if (speechStart > 0) speechStart else end - 2000
                onFinal(Utterance(text, start, end))
            }
            onPartial("")
            restart(100)
        }
        override fun onError(error: Int) {
            when (error) {
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { onState("Microphone permission needed"); running = false }
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> restart(1000)
                SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE, SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> fallBackFromOnDevice()
                else -> restart(250)
            }
        }
    }

    companion object { const val TAG = "SpeechLoop" }
}
