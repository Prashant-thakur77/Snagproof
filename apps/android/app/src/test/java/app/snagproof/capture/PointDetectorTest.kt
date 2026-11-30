package app.snagproof.capture

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class PointDetectorTest {
    private fun s(t: Long, x: Float = 0.5f, y: Float = 0.5f, score: Float = 0.9f) = HandSample(t, x, y, score, 0.9f)

    @Test fun stillPointingForHalfASecondIsAHold() {
        val d = PointDetector()
        listOf(0L, 200, 400, 600).forEach { d.add(s(it)) }
        val h = d.current()
        assertNotNull(h)
        assertEquals(600L, h!!.durationMs)
    }

    @Test fun tooShortIsNotAHold() {
        val d = PointDetector()
        listOf(0L, 200).forEach { d.add(s(it)) }
        assertNull(d.current())
    }

    @Test fun movingFingerBreaksTheHold() {
        val d = PointDetector()
        d.add(s(0)); d.add(s(200, x = 0.6f)); d.add(s(400, x = 0.7f))
        assertNull(d.current())
    }

    @Test fun oneFrameGapIsAllowed() {
        val d = PointDetector()
        d.add(s(0)); d.add(s(200)); d.add(null); d.add(s(600))
        assertNotNull(d.current())
    }

    @Test fun pairsTheHoldNearTheMention() {
        val d = PointDetector()
        listOf(1000L, 1200, 1400, 1600).forEach { d.add(s(it, 0.3f, 0.4f)) }
        d.add(null); d.add(null)
        val h = d.pairWith(mentionStartMs = 2500, mentionEndMs = 4000)
        assertNotNull(h)
        assertEquals(0.3f, h!!.x, 0.001f)
        // Each hold is used once.
        assertNull(d.pairWith(2500, 4000))
    }

    @Test fun holdTooEarlyIsNotPaired() {
        val d = PointDetector()
        listOf(0L, 200, 400, 600).forEach { d.add(s(it)) }
        d.add(null); d.add(null)
        assertNull(d.pairWith(mentionStartMs = 5000, mentionEndMs = 6000))
    }

    @Test fun pointingScoreRecognisesAnExtendedIndexFinger() {
        // Wrist at the bottom, index straight up, other fingers folded near the palm.
        val lm = MutableList(21) { 0.5f to 0.8f }
        lm[0] = 0.5f to 1.0f
        lm[5] = 0.5f to 0.7f; lm[6] = 0.5f to 0.6f; lm[7] = 0.5f to 0.5f; lm[8] = 0.5f to 0.4f
        lm[9] = 0.55f to 0.7f; lm[12] = 0.55f to 0.85f
        lm[13] = 0.6f to 0.72f; lm[16] = 0.6f to 0.86f
        lm[17] = 0.65f to 0.75f; lm[20] = 0.63f to 0.88f
        assertEquals(1f, PointDetector.pointingScore(lm), 0.01f)
    }
}
