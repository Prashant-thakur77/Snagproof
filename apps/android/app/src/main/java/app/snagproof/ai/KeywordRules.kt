package app.snagproof.ai

/** No-model fallback for T1 (and the provisional T2 draft): keyword rules, no AI. */
object KeywordRules {
    private val FIXED = Regex("""\b(fixed|repaired|replaced|done|resolved|taken care of|good now|looks good)\b""", RegexOption.IGNORE_CASE)
    private val NOT_FIXED = Regex("""\b(still (there|not|broken|missing|damaged)|not (fixed|done|repaired)|hasn'?t been|wasn'?t fixed)\b""", RegexOption.IGNORE_CASE)
    private val DEFECT = Regex(
        """\b(missing|broken|crack(ed|s)?|chip(ped|s)?|scratch(ed|es)?|scuff(ed|s)?|dent(ed|s)?|stain(ed|s)?|loose|leak(s|ing)?|damaged?|""" +
            """hole|gap|marks?|paint|uneven|not working|doesn'?t work|won'?t|needs?|peeling|dirty|smudge|exposed|unfinished|""" +
            """misaligned|crooked|sticks?|sticking|torn|ripped|rust(y|ed)?|mold|missing caulk|caulk|grout|nail pops?|screws?)\b""",
        RegexOption.IGNORE_CASE,
    )
    private val FILLER = Regex("""^\s*(okay|ok|next|alright|all right|um+|uh+|so|and)[\s.,!]*$""", RegexOption.IGNORE_CASE)

    fun matchRoom(text: String, rooms: List<String>): String? {
        val t = text.lowercase()
        return rooms.firstOrNull { t.contains(it.lowercase()) }
            ?: rooms.firstOrNull { r -> r.lowercase().split(" ").any { w -> w.length > 3 && t.contains(w) } }
    }

    fun classify(text: String, rooms: List<String>): TurnLabel {
        val room = matchRoom(text, rooms)
        val clean = text.trim().trimEnd('.', ',', '!', '?')
        return when {
            FILLER.matches(text) || clean.isBlank() -> TurnLabel(kind = "other")
            NOT_FIXED.containsMatchIn(text) -> TurnLabel(kind = "status_update", room = room, claimed = "not_fixed")
            FIXED.containsMatchIn(text) -> TurnLabel(kind = "status_update", room = room, claimed = "fixed")
            DEFECT.containsMatchIn(text) -> TurnLabel(kind = "defect", room = room, defects = listOf(clean.take(80)))
            room != null && clean.split(Regex("\\s+")).size <= 5 -> TurnLabel(kind = "location", room = room)
            else -> TurnLabel(kind = "other", room = room)
        }
    }

    /** Provisional item when no model can run: title only, trade general, needs a look. */
    fun provisionalDraft(defect: String, room: String?): ItemDraft {
        val title = defect.replaceFirstChar { it.uppercase() }.take(60)
        return ItemDraft(
            title = title,
            description = defect.replaceFirstChar { it.uppercase() }.let { if (it.endsWith('.')) it else "$it." },
            location_detail = null,
            action = "Inspect and fix",
            trade = "general",
            severity = "cosmetic",
            room = room,
            confidence = 0.3,
        )
    }
}
