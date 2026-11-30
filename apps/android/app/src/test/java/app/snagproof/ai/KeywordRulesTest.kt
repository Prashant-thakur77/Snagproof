package app.snagproof.ai

import org.junit.Assert.assertEquals
import org.junit.Test

class KeywordRulesTest {
    private val rooms = listOf("Kitchen", "Bathroom", "Bedroom", "Hallway", "Living room")

    @Test fun defectSentence() {
        val l = KeywordRules.classify("there is a light bulb missing on the range hood,", rooms)
        assertEquals("defect", l.kind)
        assertEquals(1, l.defects.size)
    }

    @Test fun roomOnly() {
        val l = KeywordRules.classify("Moving into the kitchen.", rooms)
        assertEquals("location", l.kind)
        assertEquals("Kitchen", l.room)
    }

    @Test fun fixedClaim() {
        val l = KeywordRules.classify("living room, the window screen is now fixed", rooms)
        assertEquals("status_update", l.kind)
        assertEquals("fixed", l.claimed)
        assertEquals("Living room", l.room)
    }

    @Test fun stillThere() {
        assertEquals("not_fixed", KeywordRules.classify("the scuffs are still there", rooms).claimed)
    }

    @Test fun filler() {
        assertEquals("other", KeywordRules.classify("okay", rooms).kind)
    }

    @Test fun provisionalDraftNeedsTradeGeneral() {
        val d = KeywordRules.provisionalDraft("outlet cover cracked", "Kitchen")
        assertEquals("general", d.trade)
        assertEquals("Outlet cover cracked", d.title)
    }
}
