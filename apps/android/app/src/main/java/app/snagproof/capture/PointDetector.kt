package app.snagproof.capture

import kotlin.math.acos
import kotlin.math.hypot
import kotlin.math.sqrt

/** One hand observation on one frame. Coordinates are normalised 0..1 on the upright frame. */
data class HandSample(val tMs: Long, val x: Float, val y: Float, val pointingScore: Float, val confidence: Float)

/** A held point: the fingertip stayed still while pointing. */
data class Hold(val startMs: Long, val endMs: Long, val x: Float, val y: Float, val frames: Int) {
    val durationMs: Long get() = endMs - startMs
}

/**
 * PointDetector (PLAN §7.4): a hold is ≥ 0.4 s and ≥ [minFrames] frames with pointingScore ≥ 0.6,
 * per-frame fingertip step ≤ 2% of the diagonal, drift from the running mean ≤ 5%, one-frame gaps allowed,
 * confidence ≥ 0.3. The fingertip is the median over the hold.
 */
class PointDetector(
    private val minHoldMs: Long = 400,
    private val minFrames: Int = 3,
    private val minScore: Float = 0.6f,
    private val maxStep: Float = 0.02f,
    private val maxDrift: Float = 0.05f,
    private val minConf: Float = 0.3f,
    private val keepMs: Long = 12_000,
) {
    private val run = mutableListOf<HandSample>()
    private var gap = 0
    private val holds = ArrayDeque<Hold>()
    private val used = mutableSetOf<Long>()

    /** Diagonal of the unit square, so steps are a fraction of it. */
    private val diag = sqrt(2f)

    @Synchronized
    fun add(s: HandSample?) {
        val ok = s != null && s.pointingScore >= minScore && s.confidence >= minConf
        if (!ok) {
            gap++
            if (gap > 1) close()
            return
        }
        s!!
        if (run.isNotEmpty()) {
            val last = run.last()
            val step = hypot(s.x - last.x, s.y - last.y) / diag
            val mx = run.map { it.x }.average().toFloat(); val my = run.map { it.y }.average().toFloat()
            val drift = hypot(s.x - mx, s.y - my) / diag
            if (step > maxStep || drift > maxDrift) close()
        }
        gap = 0
        run += s
        while (holds.isNotEmpty() && s.tMs - holds.first().endMs > keepMs) holds.removeFirst()
    }

    /** The hold in progress, if it already qualifies. */
    @Synchronized
    fun current(): Hold? = toHold(run)

    private fun close() {
        toHold(run)?.let { holds.addLast(it) }
        run.clear()
        gap = 0
    }

    private fun toHold(r: List<HandSample>): Hold? {
        if (r.size < minFrames) return null
        val dur = r.last().tMs - r.first().tMs
        if (dur < minHoldMs) return null
        val xs = r.map { it.x }.sorted(); val ys = r.map { it.y }.sorted()
        return Hold(r.first().tMs, r.last().tMs, xs[xs.size / 2], ys[ys.size / 2], r.size)
    }

    /** Longest unused hold within −2.0 s / +1.0 s of the mention (ties broken by closeness). */
    @Synchronized
    fun pairWith(mentionStartMs: Long, mentionEndMs: Long): Hold? {
        val all = holds.toList() + listOfNotNull(toHold(run))
        val from = mentionStartMs - 2000; val to = mentionEndMs + 1000
        val best = all.filter { it.endMs >= from && it.startMs <= to && it.startMs !in used }
            .sortedWith(compareByDescending<Hold> { it.durationMs }.thenBy { kotlin.math.abs(it.startMs - mentionStartMs) })
            .firstOrNull()
        best?.let { used += it.startMs }
        return best
    }

    companion object {
        /**
         * pointingScore from 21 landmarks (x, y in a common scale): index extended (angles at PIP and DIP > 160°)
         * and middle, ring and pinky curled (tip closer to the wrist than the MCP).
         */
        fun pointingScore(lm: List<Pair<Float, Float>>): Float {
            if (lm.size < 21) return 0f
            fun angle(a: Int, b: Int, c: Int): Double {
                val (ax, ay) = lm[a]; val (bx, by) = lm[b]; val (cx, cy) = lm[c]
                val v1x = ax - bx; val v1y = ay - by; val v2x = cx - bx; val v2y = cy - by
                val d = hypot(v1x, v1y) * hypot(v2x, v2y)
                if (d == 0f) return 0.0
                return Math.toDegrees(acos(((v1x * v2x + v1y * v2y) / d).toDouble().coerceIn(-1.0, 1.0)))
            }
            fun dist(a: Int, b: Int) = hypot(lm[a].first - lm[b].first, lm[a].second - lm[b].second)
            val indexStraight = angle(5, 6, 7) > 160 && angle(6, 7, 8) > 160
            val curled = listOf(12 to 9, 16 to 13, 20 to 17).count { (tip, mcp) -> dist(tip, 0) < dist(mcp, 0) }
            return (if (indexStraight) 0.5f else 0f) + 0.5f * curled / 3f
        }
    }
}
