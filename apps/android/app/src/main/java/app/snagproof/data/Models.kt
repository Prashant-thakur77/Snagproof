package app.snagproof.data

import com.google.firebase.firestore.DocumentSnapshot

val TRADE_LABEL = mapOf(
    "electrical" to "Electrical", "plumbing" to "Plumbing", "drywall" to "Drywall", "painting" to "Painting",
    "carpentry_millwork" to "Carpentry & millwork", "doors_hardware" to "Doors & hardware", "flooring" to "Flooring",
    "windows_glazing" to "Windows & glazing", "hvac" to "HVAC", "appliances" to "Appliances", "cleaning" to "Cleaning",
    "general" to "General",
)
val TRADES = TRADE_LABEL.keys.toList()
val SEVERITY_LABEL = mapOf("cosmetic" to "Cosmetic", "functional" to "Functional", "safety" to "Safety")
val STATUS_LABEL = mapOf("open" to "Open", "dispatched" to "Open", "needs_review" to "Needs a look", "closed" to "Signed off")

fun tradeLabel(t: String?) = TRADE_LABEL[t] ?: (t ?: "General")

data class Project(
    val id: String,
    val name: String,
    val rooms: List<String>,
    val privacyStrict: Boolean,
)

data class DraftedBy(
    val inferenceSource: String,
    val model: String,
    val routerReason: String,
    val routerExplain: String,
    val latencyMs: Long,
)

data class Verification(
    val consistent: Boolean,
    val frameShowsDefect: Boolean,
    val issues: List<String>,
    val note: String?,
    val model: String,
)

data class Item(
    val id: String,
    val number: Int,
    val walkId: String?,
    val title: String,
    val description: String,
    val action: String,
    val trade: String,
    val room: String?,
    val locationDetail: String?,
    val severity: String,
    val status: String,
    val reviewReason: String?,
    val quote: String?,
    val quoteStartS: Double?,
    val quoteEndS: Double?,
    val confidence: Double?,
    val frameGs: String?,
    val frameUrl: String?,
    val frameT: Double?,
    val localPath: String?,
    /** Evidence with the "pointed here" mark drawn in, when the inspector pointed. */
    val localPointingPath: String?,
    val pointer: Pair<Double, Double>?,
    val draftedBy: DraftedBy?,
    val offline: Boolean,
    val precheckShows: Boolean?,
    val precheckIssue: String?,
    val verification: Verification?,
    val provisional: Boolean,
    val createdAtMs: Long,
) {
    companion object {
        @Suppress("UNCHECKED_CAST")
        fun from(d: DocumentSnapshot): Item {
            val ev = d.get("evidence") as? Map<String, Any?>
            val prov = d.get("provenance") as? Map<String, Any?>
            val db = prov?.get("drafted_by") as? Map<String, Any?>
            val ver = d.get("verification") as? Map<String, Any?>
            val pre = d.get("precheck") as? Map<String, Any?>
            return Item(
                id = d.id,
                number = (d.getLong("number") ?: 0L).toInt(),
                walkId = d.getString("origin_walk_id"),
                title = d.getString("title") ?: "",
                description = d.getString("description") ?: "",
                action = d.getString("action") ?: "",
                trade = d.getString("trade") ?: "general",
                room = d.getString("room"),
                locationDetail = d.getString("location_detail"),
                severity = d.getString("severity") ?: "cosmetic",
                status = d.getString("status") ?: "open",
                reviewReason = d.getString("review_reason"),
                quote = d.getString("quote"),
                quoteStartS = d.getDouble("quote_start_s"),
                quoteEndS = d.getDouble("quote_end_s"),
                confidence = d.getDouble("confidence"),
                frameGs = ev?.get("frame_gs") as? String,
                frameUrl = ev?.get("frame_url") as? String,
                frameT = (ev?.get("t") as? Number)?.toDouble(),
                localPath = ev?.get("local_path") as? String,
                localPointingPath = ev?.get("local_pointing_path") as? String,
                pointer = (ev?.get("pointer") as? Map<String, Any?>)?.let { pt ->
                    val x = (pt["x"] as? Number)?.toDouble(); val y = (pt["y"] as? Number)?.toDouble()
                    if (x != null && y != null) x to y else null
                },
                draftedBy = db?.let {
                    DraftedBy(
                        inferenceSource = it["inference_source"] as? String ?: "rules",
                        model = it["model"] as? String ?: "",
                        routerReason = it["router_reason"] as? String ?: "",
                        routerExplain = it["router_explain"] as? String ?: "",
                        latencyMs = (it["latency_ms"] as? Number)?.toLong() ?: 0L,
                    )
                },
                offline = prov?.get("offline") as? Boolean ?: false,
                precheckShows = pre?.get("frame_shows_defect") as? Boolean,
                precheckIssue = pre?.get("issue") as? String,
                verification = ver?.let {
                    Verification(
                        consistent = it["consistent"] as? Boolean ?: false,
                        frameShowsDefect = it["frame_shows_defect"] as? Boolean ?: false,
                        issues = (it["issues"] as? List<*>)?.mapNotNull { x -> x as? String } ?: emptyList(),
                        note = it["note"] as? String,
                        model = it["model"] as? String ?: "",
                    )
                },
                provisional = d.getBoolean("provisional") ?: false,
                createdAtMs = d.getTimestamp("created_at")?.toDate()?.time ?: System.currentTimeMillis(),
            )
        }
    }
}

data class ModelCallRow(
    val id: String,
    val task: String,
    val source: String,
    val model: String,
    val explain: String,
    val latencyMs: Long,
    val costUsd: Double,
    val ok: Boolean,
    val errorCode: String?,
    val atMs: Long,
) {
    companion object {
        fun from(d: DocumentSnapshot) = ModelCallRow(
            id = d.id,
            task = d.getString("task") ?: "",
            source = d.getString("inference_source") ?: "rules",
            model = d.getString("model") ?: "",
            explain = d.getString("router_explain") ?: d.getString("router_reason") ?: "",
            latencyMs = d.getLong("latency_ms") ?: 0L,
            costUsd = d.getDouble("est_cost_usd") ?: 0.0,
            ok = d.getBoolean("ok") ?: true,
            errorCode = d.getString("error_code"),
            atMs = d.getTimestamp("at")?.toDate()?.time ?: d.getLong("client_at_ms") ?: 0L,
        )
    }
}
