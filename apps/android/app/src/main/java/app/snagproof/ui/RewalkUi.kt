package app.snagproof.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.snagproof.ai.Rewalk
import app.snagproof.capture.PillInfo
import app.snagproof.capture.RecheckCard

/** "First walk" / "Re-walk: check fixes" segmented control (64 dp targets). */
@Composable
fun WalkKindSwitch(rewalk: Boolean, openCount: Int, loading: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().background(Snag.Surface).padding(horizontal = 8.dp, vertical = 6.dp).height(64.dp)
            .clip(RoundedCornerShape(10.dp)).border(1.dp, Snag.Line, RoundedCornerShape(10.dp)).selectableGroup(),
    ) {
        Segment("First walk", null, !rewalk, Modifier.weight(1f)) { onChange(false) }
        Box(Modifier.width(1.dp).fillMaxHeight().background(Snag.Line))
        val sub = when {
            !rewalk -> null
            loading -> "Loading open items…"
            else -> "$openCount open item${if (openCount == 1) "" else "s"} to check"
        }
        Segment("Re-walk: check fixes", sub, rewalk, Modifier.weight(1f)) { onChange(true) }
    }
}

@Composable
private fun Segment(label: String, sub: String?, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    Column(
        modifier.fillMaxHeight().background(if (selected) Snag.Text else Snag.Surface)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(label, color = if (selected) Snag.OnCore else Snag.Text, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
        if (sub != null) Text(sub, color = if (selected) Snag.OnCoreQuiet else Snag.Secondary, fontSize = 12.sp, maxLines = 1)
    }
}

private fun kindOf(source: String): PillKind = when (source) {
    "checking" -> PillKind.CHECKING
    "queued" -> PillKind.QUEUED
    else -> pillKindFor(source)
}

@Composable
private fun StepPill(task: String, p: PillInfo) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(task, fontFamily = MartianMono, fontSize = 11.sp, color = Snag.Secondary)
        Spacer(Modifier.width(4.dp))
        InferencePill(kindOf(p.source), p.latencyMs, p.explain, p.model.ifBlank { null }, small = true)
    }
}

private fun claimWord(c: String) = when (c) { "fixed" -> "Fixed"; "not_fixed" -> "Not fixed"; else -> "Unclear" }

/** One re-walk check: item, words, before/after photos, where each step ran, and the closure decision. */
@Composable
fun RecheckCardView(c: RecheckCard) {
    val falseFix = c.falseFix
    Card(
        colors = CardDefaults.cardColors(containerColor = Snag.Surface),
        shape = RoundedCornerShape(10.dp),
        border = if (falseFix) BorderStroke(2.dp, Snag.Redline) else null,
        modifier = Modifier.width(330.dp),
    ) {
        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (c.number != null) TapeTab(c.number) else Text("No match", color = Snag.Secondary, fontFamily = MartianMono, fontSize = 12.sp)
                Spacer(Modifier.width(8.dp))
                Text(c.title ?: "Matching…", style = MaterialTheme.typography.titleMedium, maxLines = 2)
            }
            Text("“${c.quote}”", fontStyle = FontStyle.Italic, color = Snag.Secondary, style = MaterialTheme.typography.bodyMedium, maxLines = 2)
            Row(Modifier.semantics(mergeDescendants = true) {
                contentDescription = if (falseFix) "Said fixed, but the photo shows it is not" else "Said: ${claimWord(c.claimed)}"
            }) {
                Text("Said: ", color = Snag.Secondary)
                Text(
                    claimWord(c.claimed),
                    fontWeight = FontWeight.Bold,
                    color = if (falseFix) Snag.RedlineText else Snag.Text,
                    textDecoration = if (falseFix) TextDecoration.LineThrough else TextDecoration.None,
                )
            }
            if (c.number != null) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Column {
                        Text("Before", fontFamily = MartianMono, fontSize = 11.sp, color = Snag.Secondary)
                        EvidenceImage(c.beforeLocal, c.beforeUrl, "First-walk photo of item ${c.number}", Modifier.size(96.dp))
                    }
                    Column {
                        Text("After", fontFamily = MartianMono, fontSize = 11.sp, color = Snag.Secondary)
                        EvidenceImage(null, null, "Re-walk photo of item ${c.number}", Modifier.size(96.dp), preloaded = c.after)
                    }
                }
            }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StepPill("T6", c.match)
                c.look?.let { StepPill("T7", it) }
                c.confirm?.let { StepPill("T8", it) }
            }
            val d = c.decision
            val (text, color) = when {
                falseFix -> Rewalk.REVIEW_FALSE_FIX to Snag.RedlineText
                d == null -> (if (c.look?.source == "queued") "Waiting for signal to compare the photos." else "Checking the photos…") to Snag.Secondary
                d.status == "closed" -> d.note to Snag.SignedText
                d.status == "needs_review" -> d.note to Snag.LookText
                else -> d.note to Snag.Secondary
            }
            Text(
                text, color = color, fontWeight = if (falseFix) FontWeight.Bold else FontWeight.Normal,
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
    }
}

/** Header over the re-walk list. */
@Composable
fun RecheckHeader(count: Int) {
    Text(
        "Re-walk checks · $count", color = Snag.Text, fontWeight = FontWeight.Bold,
        modifier = Modifier.fillMaxWidth().background(Snag.Background).padding(start = 12.dp, top = 8.dp),
    )
}
