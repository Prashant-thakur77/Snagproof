package app.snagproof.ui

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.snagproof.android.BuildConfig
import app.snagproof.android.Graph
import app.snagproof.data.Item
import app.snagproof.data.SEVERITY_LABEL
import app.snagproof.data.Session
import app.snagproof.data.tradeLabel
import app.snagproof.router.Connectivity
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.launch

private fun mmss(s: Double?): String = s?.let { "%d:%02d".format(it.toInt() / 60, it.toInt() % 60) } ?: "–"

@Composable
fun ItemDetailScreen(itemId: String, onBack: () -> Unit) {
    val project = Graph.repo.project
    val flow = remember(itemId) { project?.let { Graph.repo.itemFlow(it.id, itemId) } ?: emptyFlow() }
    val item by flow.collectAsState(initial = null)
    val pending by Graph.queue.tasks.collectAsState()
    val real by Graph.signals.realConnectivity.collectAsState()
    val sim by Graph.debug.simulateOffline.collectAsState()
    val offline = sim || real == Connectivity.OFFLINE

    Column(Modifier.fillMaxSize().background(Snag.Background).statusBarsPadding()) {
        BackRow(item?.let { "Item ${it.number}" } ?: "Item", onBack)
        val it = item ?: run { Text("Loading…", Modifier.padding(20.dp)); return@Column }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            EvidenceImage(it.localPath, it.frameUrl, "Evidence photo: ${it.title}" + if (it.pointer != null) ". The blue ring marks where the inspector pointed." else "", Modifier.fillMaxWidth().aspectRatio(3f / 4f), pointingPath = it.localPointingPath, pointer = it.pointer)
            Row(verticalAlignment = Alignment.CenterVertically) {
                TapeTab(it.number); Spacer(Modifier.width(8.dp)); StatusPill(it.status)
                Spacer(Modifier.width(8.dp))
                checkPill(it, pending.map { p -> p.key }.toSet(), offline)?.let { k -> InferencePill(k, small = true) }
            }
            Text(it.title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
            it.reviewReason?.let { r -> Text(r, color = Snag.LookText, fontWeight = FontWeight.SemiBold) }
            Text(it.description, style = MaterialTheme.typography.bodyLarge)
            DetailCard("Details") {
                KV("Action", it.action)
                KV("Trade", tradeLabel(it.trade))
                KV("Room", it.room ?: "Not said")
                KV("Where", it.locationDetail ?: "–")
                KV("Severity", SEVERITY_LABEL[it.severity] ?: it.severity)
                KV("Confidence", it.confidence?.let { c -> "%.0f%%".format(c * 100) } ?: "–")
            }
            EvidenceChain(it, offline)
        }
    }
}

@Composable
private fun EvidenceChain(it: Item, offline: Boolean) {
    DetailCard("How we know") {
        KV("Frame", "at ${mmss(it.frameT)} of the walk · Phone camera")
        KV("Quote", it.quote?.let { q -> "“$q” (${mmss(it.quoteStartS)}–${mmss(it.quoteEndS)}) · speech recognised on this phone" } ?: "–")
        val d = it.draftedBy
        Text("Drafted", fontWeight = FontWeight.Bold)
        if (d != null) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                InferencePill(pillKindFor(d.inferenceSource), d.latencyMs, d.routerExplain, d.model, small = true)
                Spacer(Modifier.width(8.dp))
                Text(d.model, color = Snag.Secondary)
            }
            Text("Why here: ${d.routerExplain.ifBlank { d.routerReason }}", color = Snag.Secondary)
            if (it.offline) Text("Drafted with no signal.", color = Snag.Secondary)
        }
        it.precheckShows?.let { ok ->
            Text("Pre-checked on device", fontWeight = FontWeight.Bold)
            Text(if (ok) "The photo seems to show it. (A device check can only flag, never clear.)" else "Flagged: ${it.precheckIssue ?: "the photo may not show it"}", color = Snag.Secondary)
        }
        Text("Verified", fontWeight = FontWeight.Bold)
        val v = it.verification
        if (v == null) {
            Text(if (offline) "Cloud check pending (waiting for signal)." else "Cloud check pending.", color = Snag.QueuedFg)
        } else {
            Row(verticalAlignment = Alignment.CenterVertically) {
                InferencePill(PillKind.CHECKED, small = true); Spacer(Modifier.width(8.dp)); Text(v.model, color = Snag.Secondary)
            }
            Text(
                if (v.consistent && v.frameShowsDefect) "Checked: matches the photo and what was said."
                else (v.issues.firstOrNull() ?: "The cloud check found a mismatch."),
                color = if (v.consistent && v.frameShowsDefect) Snag.SignedText else Snag.LookText,
            )
            v.note?.takeIf { n -> n.isNotBlank() }?.let { n -> Text(n, color = Snag.Secondary) }
        }
        KV("Pointing", if (it.pointer != null) "Pointed here: the blue ring is where the finger held still." else "Voice only: nobody pointed, so no marker.")
        KV("Outline", "No outline in this build. No box beats a wrong box.")
    }
}

@Composable
fun DetailCard(title: String, content: @Composable () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Snag.Surface), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
            content()
        }
    }
}

@Composable
fun KV(k: String, v: String) {
    Row { Text(k, color = Snag.Secondary, modifier = Modifier.width(96.dp)); Text(v, modifier = Modifier.weight(1f)) }
}

@Composable
fun ProcessingScreen(onBack: () -> Unit) {
    val project = Graph.repo.project
    val walkId = Graph.repo.lastWalkId
    val flow = remember(walkId) { if (project != null && walkId != null) Graph.repo.modelCallsFlow(project.id, walkId) else emptyFlow() }
    val calls by flow.collectAsState(initial = emptyList())
    val ai = calls.filter { it.source != "rules" }
    val onDevice = ai.count { it.source == "on_device" }
    val cost = calls.sumOf { it.costUsd }
    Column(Modifier.fillMaxSize().background(Snag.Background).statusBarsPadding()) {
        BackRow("How this walk was processed", onBack)
        if (walkId == null) { Text("No walk yet.", Modifier.padding(20.dp)); return@Column }
        Column(Modifier.padding(horizontal = 16.dp)) {
            Text("$onDevice of ${ai.size} AI calls ran on this phone", style = MaterialTheme.typography.headlineMedium)
            Text(
                "${calls.size - ai.size} handled by keyword rules. Cloud cost about $${"%.4f".format(cost)}.",
                color = Snag.Secondary,
            )
        }
        LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(calls.reversed(), key = { it.id }) { c ->
                Card(colors = CardDefaults.cardColors(containerColor = Snag.Surface), modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(c.task, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(40.dp))
                            Text(runCatching { app.snagproof.router.TaskId.valueOf(c.task).label }.getOrDefault(c.task), Modifier.weight(1f))
                            InferencePill(pillKindFor(c.source), c.latencyMs, c.explain, c.model, small = true)
                        }
                        Text(
                            "${c.model} · ${c.explain}" + (if (c.costUsd > 0) " · $${"%.5f".format(c.costUsd)}" else "") +
                                (if (!c.ok) " · failed (${c.errorCode})" else ""),
                            color = Snag.Secondary, style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun SettingsScreen(onBack: () -> Unit) {
    val d = Graph.debug
    val forceCloud by d.forceCloud.collectAsState()
    val forceOnDevice by d.forceOnDevice.collectAsState()
    val simOffline by d.simulateOffline.collectAsState()
    val progress by Graph.ai.progress.collectAsState()
    val state by Graph.ai.modelState.collectAsState()
    val session by Graph.repo.session.collectAsState()
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    Column(Modifier.fillMaxSize().background(Snag.Background).statusBarsPadding()) {
        BackRow("Settings", onBack)
        Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            ModelStatusCard(progress) { scope.launch { Graph.ai.downloadAndWarm(Graph.remote.modelCloudText) } }
            Text("Model state: ${state.name.lowercase()}", color = Snag.Secondary)
            val sun by d.sunMode.collectAsState()
            DetailCard("Display") {
                Toggle("Sun mode", "Higher contrast for bright sites.", sun) { d.setSunMode(it) }
            }
            DetailCard("Router test switches") {
                Toggle("Force cloud", "Every task goes to the cloud (queued with no signal).", forceCloud) { d.setForceCloud(it) }
                HorizontalDivider()
                Toggle("Force on-device", "Tasks the phone can run stay on the phone.", forceOnDevice) { d.setForceOnDevice(it) }
                HorizontalDivider()
                Toggle("Simulate offline", "The router and cloud queue act as if there's no signal.", simOffline) {
                    d.setSimulateOffline(it)
                    if (!it) Graph.kickQueue()
                }
            }
            val s = session
            if (s is Session.Ready) {
                DetailCard("Project") {
                    Toggle("Private site", "AI tasks never leave this phone.", s.project.privacyStrict) { v -> Graph.repo.setPrivacyStrict(s.project, v) }
                    KV("Project", s.project.id)
                    KV("User", s.uid.take(10) + "…")
                }
            }
            DetailCard("App Check") {
                if (BuildConfig.USE_DEBUG_APPCHECK) {
                    Text(
                        if (BuildConfig.APPCHECK_DEBUG_TOKEN.isNotBlank()) "Debug provider with a pre-registered debug token (this is a ${BuildConfig.BUILD_TYPE} build)."
                        else "Debug provider. Find the token in logcat (tag DebugAppCheckProvider) and register it in the Firebase console.",
                    )
                } else Text("Play Integrity.")
            }
            Text("Snagproof ${BuildConfig.VERSION_NAME} (${BuildConfig.BUILD_TYPE})", color = Snag.Secondary,
                modifier = Modifier.padding(top = 8.dp).semantics { }.let { m -> m })
            androidx.compose.material3.TextButton(onClick = {
                d.setOnboarded(false); Toast.makeText(ctx, "Onboarding will show next launch", Toast.LENGTH_SHORT).show()
            }) { Text("Show onboarding again") }
        }
    }
}

@Composable
private fun Toggle(title: String, sub: String, value: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(sub, color = Snag.Secondary, style = MaterialTheme.typography.bodyMedium)
        }
        Switch(checked = value, onCheckedChange = onChange)
    }
}
