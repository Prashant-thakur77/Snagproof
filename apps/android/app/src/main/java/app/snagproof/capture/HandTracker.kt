package app.snagproof.capture

import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarker

/** MediaPipe Hand Landmarker (one hand). Turned off if the bundled model is missing or fails to load. */
class HandTracker(context: Context) {
    private val landmarker: HandLandmarker? = try {
        val ok = context.assets.list("")?.contains(MODEL) == true
        if (!ok) null else HandLandmarker.createFromOptions(
            context,
            HandLandmarker.HandLandmarkerOptions.builder()
                .setBaseOptions(BaseOptions.builder().setModelAssetPath(MODEL).build())
                .setRunningMode(RunningMode.IMAGE)
                .setNumHands(1)
                .setMinHandDetectionConfidence(0.5f)
                .build(),
        )
    } catch (t: Throwable) {
        Log.w(TAG, "Hand tracking off", t)
        null
    }

    val enabled: Boolean get() = landmarker != null

    /** Index fingertip and pointing score on an upright bitmap, or null when no hand is found. */
    fun detect(bmp: Bitmap, tMs: Long): HandSample? {
        val lm = landmarker ?: return null
        return try {
            val res = lm.detect(BitmapImageBuilder(bmp).build())
            val hand = res.landmarks().firstOrNull() ?: return null
            val aspect = bmp.width.toFloat() / bmp.height
            val pts = hand.map { (it.x() * aspect) to it.y() }
            val tip = hand[8]
            val conf = res.handedness().firstOrNull()?.firstOrNull()?.score() ?: 0.5f
            HandSample(tMs, tip.x().coerceIn(0f, 1f), tip.y().coerceIn(0f, 1f), PointDetector.pointingScore(pts), conf)
        } catch (t: Throwable) {
            null
        }
    }

    fun close() { runCatching { landmarker?.close() } }

    companion object {
        const val TAG = "HandTracker"
        const val MODEL = "hand_landmarker.task"
    }
}
