package app.snagproof.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The closure decision table, same six cases as the web app's closure tests, plus the T6 keyword fallback. */
class RewalkTest {

    @Test fun signsOffOnlyWhenSaidFixedLooksFixedAndSecondCheckSaysYes() {
        val d = Rewalk.decideClosure("fixed", "no", "yes")
        assertEquals("signed_off", d.decision)
        assertEquals("closed", d.status)
    }

    @Test fun catchesAFalseFixedSaidFixedStillVisible() {
        val d = Rewalk.decideClosure("fixed", "yes", null)
        assertEquals("needs_review", d.decision)
        assertEquals(Rewalk.REVIEW_FALSE_FIX, d.note)
        assertEquals("Marked fixed on the re-walk, but the defect is still visible.", d.note)
    }

    @Test fun holdsAFixTheSecondCheckDoesNotConfirm() {
        assertEquals("needs_review", Rewalk.decideClosure("fixed", "no", "unclear").status)
        assertEquals("needs_review", Rewalk.decideClosure("fixed", "no", "no").status)
    }

    @Test fun flagsAnUnclearPhotoForALook() {
        assertEquals("needs_review", Rewalk.decideClosure("fixed", "unclear", null).status)
    }

    @Test fun keepsNotFixedItemsOpen() {
        val d = Rewalk.decideClosure("not_fixed", null, null)
        assertEquals("still_open", d.decision)
        assertEquals("open", d.status)
    }

    @Test fun asksForALookWhenItLooksFixedButNobodySaidSo() {
        assertEquals("needs_review", Rewalk.decideClosure("unclear", "no", null).status)
    }

    @Test fun visionStatusWords() {
        assertEquals("still_visible", Rewalk.visionStatus("yes"))
        assertEquals("fixed", Rewalk.visionStatus("no"))
        assertEquals("unclear", Rewalk.visionStatus("unclear"))
        assertEquals("not_checked", Rewalk.visionStatus(null))
    }

    private val open = listOf(
        OpenItem("a", 1, "Cabinet knob missing", "A bathroom cabinet door is missing its knob.", "Bathroom", "bathroom cabinet", null, null),
        OpenItem("b", 2, "Range hood light bulb missing", "The light on the range hood has no bulb.", "Kitchen", "range hood", null, null),
        OpenItem("c", 3, "Window screen not placed", "The living room window screen is not properly placed.", "Living room", "window", null, null),
    )

    @Test fun keywordFallbackMatchesTheItemWithTheMostWordsInCommon() {
        val m = Rewalk.matchByWords("the range hood bulb is fixed now", open, "fixed")
        assertEquals(2, m.item_number)
        assertEquals("fixed", m.claimed)
        assertTrue(m.confidence >= 0.5)
        assertEquals(2, Rewalk.pick(m, open, 0.5)?.number)
    }

    @Test fun keywordFallbackReturnsNoItemForChatter() {
        val m = Rewalk.matchByWords("okay let's keep going", open, null)
        assertNull(m.item_number)
        assertEquals("unclear", m.claimed)
        assertNull(Rewalk.pick(m, open, 0.5))
    }

    @Test fun matchBelowTheThresholdIsNotUsed() {
        val m = StatusMatch(item_number = 1, claimed = "fixed", confidence = 0.3)
        assertNull(Rewalk.pick(m, open, 0.5))
        assertEquals(1, Rewalk.pick(m, open, 0.2)?.number)
    }

    @Test fun keywordFallbackWithNoOpenItems() {
        val m = Rewalk.matchByWords("cabinet knob fixed", emptyList(), "fixed")
        assertNull(m.item_number)
    }
}
