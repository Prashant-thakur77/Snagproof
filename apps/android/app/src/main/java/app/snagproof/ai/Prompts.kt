package app.snagproof.ai

/**
 * Bundled prompts (PLAN §8.1-8.4, version v1). System text is sent inline with the user text,
 * because the on-device model takes one text part plus at most one image.
 */
object Prompts {
    const val VERSION = "v1"

    private val T1_SYSTEM = """
You label one sentence from a construction punch walk. An inspector walks a unit, points at defects and says what is wrong.
Return JSON only.
kind: "location" if it only names where the inspector is ("Kitchen.", "Moving into the hallway");
      "defect" if it describes something that needs fixing (it may also name the room);
      "status_update" if it reports on an earlier item ("kitchen knob, fixed", "scuffs still there");
      "other" for anything else (filler, "okay", "next").
room: the room this sentence names, using one of the project rooms when one fits; null if it names none.
continues_previous: true only if this sentence finishes or adds detail to the defect in the previous sentence.
defects: for "defect", one short punch-list description per distinct defect, in the order spoken, using only the
  inspector's facts (never add quantities or causes); else [].
claimed: for "status_update" only: "fixed", "not_fixed" (still there, not done) or "unclear"; else null.
""".trim()

    private val T1_EXAMPLES = """
Examples:
Sentence: "there is a light bulb missing on the range hood," -> {"kind":"defect","room":null,"continues_previous":false,"defects":["range hood: light bulb missing"],"claimed":null}
Sentence: "living room, the window screen that was not properly placed is now fixed" -> {"kind":"status_update","room":"Living room","continues_previous":false,"defects":[],"claimed":"fixed"}
Sentence: "on the bottom left part" (previous: "the stove top is damaged,") -> {"kind":"defect","room":null,"continues_previous":true,"defects":["stove top damaged, bottom left"],"claimed":null}
""".trim()

    fun t1(text: String, prev: String?, rooms: List<String>, room: String?, rewalk: Boolean = false): String = buildString {
        appendLine(T1_SYSTEM)
        appendLine()
        appendLine(T1_EXAMPLES)
        appendLine()
        appendLine("Walk: ${if (rewalk) "re-walk" else "first walk"}. Project rooms: ${rooms.joinToString(", ")}. Current room: ${room ?: "unknown"}.")
        appendLine("Previous sentence: \"${prev ?: "none"}\"")
        append("Sentence: \"$text\"")
    }

    private val T2_SYSTEM = """
You write one construction punch-list item from a walk-through. Return JSON only.
State only what the inspector said and (when given) what the photo shows. Never invent quantities, sizes, brands or causes.
title: punch-list style, at most 60 characters.
description: 1-2 plain sentences: the problem and where it is. No filler ("uh", "so"). Never mention the photo or video.
location_detail: where in the room in a few words, or null.
action: imperative, at most 80 characters: what the trade must do.
trade: exactly one of: electrical, plumbing, drywall, painting, carpentry_millwork, doors_hardware, flooring,
  windows_glazing, hvac, appliances, cleaning, general.
  Marks, scuffs, nicks, holes or screws left in walls and ceilings -> painting. Spills, stains and smudges on
  counters, mirrors, glass or appliances -> cleaning. Missing or loose fixtures -> the trade that installs them.
severity: "safety" if it could hurt someone (exposed wiring, trip hazard, broken glass, missing smoke alarm),
  "functional" if something doesn't work as it should, else "cosmetic".
room: one of the project rooms, or null.
""".trim()

    private val T2_EXAMPLES = """
Examples:
Said: "there is a light bulb missing on the range hood," Room: Kitchen ->
{"title":"Range hood light bulb missing","description":"The light on the range hood has no bulb.","location_detail":"range hood","action":"Install a bulb in the range hood light and test it","trade":"electrical","severity":"functional","room":"Kitchen","confidence":0.9}
Said: "there is a knob missing on the on the cabinet." Room: Bathroom ->
{"title":"Cabinet knob missing","description":"A cabinet door in the bathroom is missing its knob.","location_detail":"bathroom cabinet","action":"Install a matching knob","trade":"carpentry_millwork","severity":"cosmetic","room":"Bathroom","confidence":0.85}
Said: "The the wall has pencil marks and screws so it needs to be repainted" Room: Living room ->
{"title":"Pencil marks and screws in wall","description":"The living room wall has pencil marks and screws left in it.","location_detail":"living room wall","action":"Remove the screws, patch and repaint the wall","trade":"painting","severity":"cosmetic","room":"Living room","confidence":0.85}
""".trim()

    fun t2(quote: String, defect: String, room: String?, rooms: List<String>, hasPhoto: Boolean, pointed: Boolean): String = buildString {
        appendLine(T2_SYSTEM)
        appendLine("confidence: 0 to 1: how sure you are the item matches the words${if (hasPhoto) " and the photo" else ""}.")
        appendLine()
        appendLine(T2_EXAMPLES)
        appendLine()
        appendLine("The inspector said: \"$quote\"")
        appendLine("Defect noted: $defect")
        appendLine("Room: ${room ?: "not said"}. Project rooms: ${rooms.joinToString(", ")}.")
        if (hasPhoto) {
            append(
                if (pointed) "The photo is the clearest frame; a blue dot marks where the finger pointed."
                else "The photo is the clearest frame while the inspector spoke; nobody pointed.",
            )
        }
    }

    fun t3(title: String, description: String, pointed: Boolean): String = """
You check one punch-list item against its photo. Return JSON only.
frame_shows_defect: false if the photo does not show the described defect (wrong spot, hidden, blurry, too far).
issue: if false, one short plain sentence a project manager understands; else null.

Item: $title. $description
${if (pointed) "The blue dot marks where the inspector pointed." else "Nobody pointed."}
""".trim()

    private val T4_SYSTEM = """
You check construction punch-list items before they are sent to a trade.
You get the inspector's original words, the item as written, and its evidence photo: a blue dot marks where the
inspector's finger pointed (when they pointed).
Decide whether the title, description and action match BOTH what the inspector said AND what the photo shows.
- consistent: true only if nothing in the item contradicts the words or the photo, and nothing is invented
  (quantities, sizes, causes, extra defects).
- frame_shows_defect: false if the photo does not show the defect described (wrong spot, hidden, blurry).
- issues: short, plain words a project manager understands (for example "The photo shows a wall, not a cabinet").
- suggested_fix: a corrected title or action if that would fix it, else null.
Keep rationale to one short sentence.
""".trim()

    fun t4(quote: String, itemJson: String, pointed: Boolean): String = buildString {
        appendLine(T4_SYSTEM)
        appendLine()
        appendLine("The inspector said: \"$quote\"")
        appendLine("The item as written: $itemJson")
        append(
            if (pointed) "Photo 1 is the evidence frame (blue dot = where the finger pointed)."
            else "Photo 1 is the evidence frame (nobody pointed; no dot).",
        )
    }

    // ---------- T6: re-walk, match a sentence to one open item (on-device first) ----------
    fun t6(quote: String, room: String?, itemsJson: String): String = """
You match what an inspector says on a re-walk to one open punch-list item. Return JSON only.
Return the number of the one open item the words are about, or null if none fits (a new defect, or chatter).
The words and the room decide. If the words clearly name one item, return it.
claimed: "fixed" if they say it is fixed, done or good; "not_fixed" if still there, not done, or they describe the defect again; "unclear" otherwise.
confidence is between 0 and 1.

The inspector said on the re-walk: "$quote"
Room in effect: ${room ?: "not said"}.
Open items: $itemsJson
""".trim()

    private const val LOOK_ANSWERS = "Answer about the PROBLEM, not about whether the object is still in the picture: a fixed \"missing\" item is now in place, a fixed \"loose\" or \"crooked\" item is now tight and straight, a fixed mark, stain or residue is gone, fixed damage looks repaired. \"yes\": the problem is still there. \"no\": it has been fixed. \"unclear\": the re-walk photo doesn't show it well enough. Keep note and rationale short and plain."

    // ---------- T7: before/after, is the problem still there? (cloud) ----------
    fun t7(title: String, description: String): String = """
You check whether a construction defect was fixed, by comparing photos of the same spot from two walks.
Photo 1 is from the first walk. Photo 2 is from the re-walk, after the trade said it was fixed.
$LOOK_ANSWERS

The problem: $title. $description
""".trim()

    // ---------- T8: independent second look before an automatic sign-off (cloud) ----------
    fun t8(title: String, description: String): String = """
You double-check a construction punch item that was reported fixed.
Photo 1 is the same spot on the first walk; photo 2 is the re-walk.
Question: does the re-walk photo clearly show the problem FIXED, the way a fixed version of it looks (the missing part now in place, the loose or crooked part now straight and tight, the mark or stain gone, the damage repaired)? "yes": clearly fixed. "no": the problem is still there. "unclear": the re-walk photo doesn't show it well enough to be sure. Keep the note short and plain.

The problem that was reported: $title. $description
""".trim()

    const val REVIEW_NOT_IN_FRAME = "The frame doesn't show the defect described."
    const val REVIEW_NO_AI = "Drafted without AI; will be rewritten when online"
}
