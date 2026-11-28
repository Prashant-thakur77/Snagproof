@file:Suppress("PropertyName", "ConstructorParameterNaming")

package app.snagproof.ai

import com.google.firebase.ai.annotations.Generable
import com.google.firebase.ai.annotations.Guide
import kotlinx.serialization.Serializable

/** T1 output: one labelled sentence of the walk. */
@Serializable
@Generable(description = "Label for one sentence from a construction punch walk")
data class TurnLabel(
    @Guide(description = "location, defect, status_update or other", enumValues = ["location", "defect", "status_update", "other"])
    val kind: String,
    @Guide(description = "Room named in this sentence, or null")
    val room: String? = null,
    @Guide(description = "True only if this sentence adds detail to the previous defect")
    val continues_previous: Boolean = false,
    @Guide(description = "One short punch-list description per distinct defect", maxItems = 3)
    val defects: List<String> = emptyList(),
    @Guide(description = "fixed, not_fixed or unclear; null unless kind is status_update")
    val claimed: String? = null,
) {
    companion object
}

/** T2 output: one drafted punch item. */
@Serializable
@Generable(description = "One construction punch-list item")
data class ItemDraft(
    @Guide(description = "Punch-list style title, at most 60 characters")
    val title: String,
    @Guide(description = "1-2 plain sentences: the problem and where it is")
    val description: String,
    @Guide(description = "Where in the room in a few words, or null")
    val location_detail: String? = null,
    @Guide(description = "Imperative, at most 80 characters: what the trade must do")
    val action: String,
    @Guide(
        description = "Exactly one trade id",
        enumValues = ["electrical", "plumbing", "drywall", "painting", "carpentry_millwork", "doors_hardware", "flooring",
            "windows_glazing", "hvac", "appliances", "cleaning", "general"],
    )
    val trade: String,
    @Guide(description = "cosmetic, functional or safety", enumValues = ["cosmetic", "functional", "safety"])
    val severity: String,
    @Guide(description = "One of the project rooms, or null")
    val room: String? = null,
    @Guide(description = "0 to 1: how sure you are the item matches the words and the photo", minimum = 0.0, maximum = 1.0)
    val confidence: Double = 0.5,
) {
    companion object
}

/** T3 output: on-device photo pre-check (flag only). */
@Serializable
@Generable(description = "Whether the photo shows the described defect")
data class Precheck(
    val frame_shows_defect: Boolean,
    @Guide(description = "If false, one short plain sentence; else null")
    val issue: String? = null,
) {
    companion object
}

/** T4 output: cloud verification of an item against its photo and quote. */
@Serializable
@Generable(description = "Check of a punch-list item against the inspector's words and the photo")
data class ItemCheck(
    val consistent: Boolean,
    val frame_shows_defect: Boolean,
    @Guide(description = "Short plain issues a project manager understands")
    val issues: List<String> = emptyList(),
    @Guide(description = "A corrected title or action, or null")
    val suggested_fix: String? = null,
    @Guide(description = "One short sentence")
    val rationale: String = "",
) {
    companion object
}

/** T6 output: which open item a re-walk sentence is about, and what was claimed. */
@Serializable
@Generable(description = "Match of a re-walk sentence to one open punch-list item")
data class StatusMatch(
    @Guide(description = "Number of the one open item the words are about, or null if none fits")
    val item_number: Int? = null,
    @Guide(description = "fixed, not_fixed or unclear", enumValues = ["fixed", "not_fixed", "unclear"])
    val claimed: String = "unclear",
    @Guide(description = "0 to 1", minimum = 0.0, maximum = 1.0)
    val confidence: Double = 0.0,
) {
    companion object
}

/** T7 output: before/after comparison, is the problem still there? */
@Serializable
@Generable(description = "Whether a construction defect is still present on the re-walk photo")
data class FixCheck(
    @Guide(description = "yes, no or unclear", enumValues = ["yes", "no", "unclear"])
    val defect_still_present: String,
    @Guide(description = "Short and plain")
    val note: String = "",
    @Guide(description = "Short and plain")
    val rationale: String = "",
) {
    companion object
}

/** T8 output: independent second look before an automatic sign-off. */
@Serializable
@Generable(description = "Whether the re-walk photo clearly shows the problem fixed")
data class FixConfirm(
    @Guide(description = "yes, no or unclear", enumValues = ["yes", "no", "unclear"])
    val shows_fixed: String,
    @Guide(description = "Short and plain")
    val note: String = "",
) {
    companion object
}
