package app.snagproof.capture

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import java.io.ByteArrayOutputStream

/** One buffered camera frame: JPEG bytes (long side ≤ 1024 px) plus its sharpness score. */
class BufferedFrame(val tMs: Long, val jpeg: ByteArray, val width: Int, val height: Int, val sharpness: Double, val hand: HandSample? = null) {
    fun bitmap(): Bitmap = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size)
}

/** Ring buffer of the last ~4 s of frames, keyed by SystemClock.elapsedRealtime(). */
class FrameRing(private val windowMs: Long = 6_000) {
    private val frames = ArrayDeque<BufferedFrame>()

    @Synchronized fun add(f: BufferedFrame) {
        frames.addLast(f)
        while (frames.isNotEmpty() && f.tMs - frames.first().tMs > windowMs) frames.removeFirst()
    }

    @Synchronized fun latest(): BufferedFrame? = frames.lastOrNull()

    /** Sharpest frame with t in [fromMs, toMs]; falls back to the newest frame. */
    @Synchronized fun sharpest(fromMs: Long, toMs: Long): BufferedFrame? =
        frames.filter { it.tMs in fromMs..toMs }.maxByOrNull { it.sharpness } ?: frames.lastOrNull()

    @Synchronized fun between(fromMs: Long, toMs: Long): List<BufferedFrame> = frames.filter { it.tMs in fromMs..toMs }

    @Synchronized fun clear() = frames.clear()

    companion object {
        const val LONG_SIDE = 1024

        /** Rotate upright, downscale to ≤ 1024 px long side, score sharpness and JPEG-encode. */
        fun encode(src: Bitmap, rotationDeg: Int, tMs: Long, onUpright: (Bitmap) -> HandSample? = { null }): BufferedFrame {
            val scale = minOf(1f, LONG_SIDE.toFloat() / maxOf(src.width, src.height))
            val m = Matrix().apply { postScale(scale, scale); postRotate(rotationDeg.toFloat()) }
            val up = Bitmap.createBitmap(src, 0, 0, src.width, src.height, m, true)
            val sharp = Sharpness.laplacianVariance(up)
            val hand = onUpright(up)
            val out = ByteArrayOutputStream()
            up.compress(Bitmap.CompressFormat.JPEG, 85, out)
            val f = BufferedFrame(tMs, out.toByteArray(), up.width, up.height, sharp, hand)
            if (up !== src) up.recycle()
            return f
        }
    }
}

object Sharpness {
    /** Variance of the 4-neighbour Laplacian on a ~160 px wide luma copy. Higher = sharper. */
    fun laplacianVariance(bmp: Bitmap): Double {
        val w = 160
        val h = maxOf(8, (bmp.height * w.toFloat() / bmp.width).toInt())
        val small = Bitmap.createScaledBitmap(bmp, w, h, true)
        val px = IntArray(w * h)
        small.getPixels(px, 0, w, 0, 0, w, h)
        if (small !== bmp) small.recycle()
        val l = IntArray(w * h) { i ->
            val c = px[i]
            ((c shr 16 and 0xff) * 299 + (c shr 8 and 0xff) * 587 + (c and 0xff) * 114) / 1000
        }
        var sum = 0.0; var sq = 0.0; var n = 0
        for (y in 1 until h - 1) for (x in 1 until w - 1) {
            val i = y * w + x
            val v = (l[i - 1] + l[i + 1] + l[i - w] + l[i + w] - 4 * l[i]).toDouble()
            sum += v; sq += v * v; n++
        }
        if (n == 0) return 0.0
        val mean = sum / n
        return sq / n - mean * mean
    }
}

/** Draws the "pointed here" mark: a tape-ink ring with a white halo and a solid centre. */
fun drawPointer(src: Bitmap, x: Float, y: Float): Bitmap {
    val out = src.copy(Bitmap.Config.ARGB_8888, true)
    val c = android.graphics.Canvas(out)
    val r = maxOf(out.width, out.height) * 0.022f
    val cx = x * out.width; val cy = y * out.height
    val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
    p.style = android.graphics.Paint.Style.STROKE
    p.color = android.graphics.Color.WHITE; p.strokeWidth = r * 0.55f
    c.drawCircle(cx, cy, r, p)
    p.color = 0xFF1A57AD.toInt(); p.strokeWidth = r * 0.3f
    c.drawCircle(cx, cy, r, p)
    p.style = android.graphics.Paint.Style.FILL
    c.drawCircle(cx, cy, r * 0.3f, p)
    return out
}
