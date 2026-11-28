package app.snagproof.ai

/** An item a re-walk checks: not signed off, not dismissed, with its first-walk photo. */
data class OpenItem(
    val id: String,
    val number: Int,
    val title: String,
    val description: String,
    val room: String?,
    val locationDetail: String?,
    /** First-walk frame already on this phone, if it was captured here. */
    val beforeLocal: String?,
    /** Uploaded first-walk frame. */
    val beforeUrl: String?,
)

/** What decideClosure returns: the closure decision, the item status it sets, and the plain note. */
data class ClosureDecision(val decision: String, val status: String, val note: String)

/** Re-walk logic shared by the capture screen and the cloud worker. Plain JVM code, so it is unit tested. */
object Rewalk {
    const val REVIEW_FALSE_FIX = "Marked fixed on the re-walk, but the defect is still visible."

    /** The closure decision table (said x camera x confirmation). Same table as the web app. */
    fun decideClosure(said: String, look: String?, confirm: String?): ClosureDecision = when {
        said == "fixed" && look == "no" && confirm == "yes" ->
            ClosureDecision("signed_off", "closed", "Signed off: the photo shows it fixed, confirmed by a second check.")
        said == "fixed" && look == "no" -> ClosureDecision("needs_review", "needs_review", "Fix not confirmed by a second check.")
        said == "fixed" && look == "yes" -> ClosureDecision("needs_review", "needs_review", REVIEW_FALSE_FIX)
        said == "fixed" -> ClosureDecision("needs_review", "needs_review", "Said fixed, but the photo doesn’t show it clearly.")
        said == "unclear" && look == "no" -> ClosureDecision("needs_review", "needs_review", "Looks fixed, but the inspector didn’t say so.")
        else -> ClosureDecision("still_open", "open", "Still open after the re-walk.")
    }

    /** closure.vision_status from the T7 answer. */
    fun visionStatus(look: String?): String = when (look) {
        "yes" -> "still_visible"
        "no" -> "fixed"
        "unclear" -> "unclear"
        else -> "not_checked"
    }

    fun normClaim(c: String?): String = when (c?.lowercase()?.trim()) {
        "fixed" -> "fixed"
        "not_fixed" -> "not_fixed"
        else -> "unclear"
    }

    fun normAnswer(a: String?): String = when (a?.lowercase()?.trim()) {
        "yes" -> "yes"
        "no" -> "no"
        else -> "unclear"
    }

    private val WORD = Regex("[a-z]{3,}")
    private fun words(t: String): Set<String> = WORD.findAll(t.lowercase()).map { it.value }.toSet()

    /** No-model fallback for T6: the open item whose words overlap the sentence most (the web `byWords`). */
    fun matchByWords(quote: String, items: List<OpenItem>, claimed: String?): StatusMatch {
        val q = words(quote)
        var best: OpenItem? = null
        var score = 0.0
        for (it in items) {
            val w = words("${it.title} ${it.description} ${it.locationDetail ?: ""}")
            val overlap = q.count { x -> x in w }.toDouble() / maxOf(1, minOf(q.size, w.size))
            if (overlap > score) { score = overlap; best = it }
        }
        return StatusMatch(
            item_number = if (best != null && score >= 0.2) best.number else null,
            claimed = normClaim(claimed),
            confidence = minOf(1.0, score + 0.3),
        )
    }

    /** The open item a T6 answer points at, or null below the confidence threshold. */
    fun pick(m: StatusMatch, items: List<OpenItem>, minConf: Double): OpenItem? =
        if (m.confidence >= minConf) items.firstOrNull { it.number == m.item_number } else null
}
