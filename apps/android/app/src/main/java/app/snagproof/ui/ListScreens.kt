package app.snagproof.ui

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Insights
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.snagproof.android.Graph
import app.snagproof.data.Item
import app.snagproof.data.Session
import app.snagproof.data.tradeLabel
import app.snagproof.router.Connectivity
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.launch

@Composable
fun OnboardingScreen(onDone: () -> Unit) {
    val progress by Graph.ai.progress.collectAsState()
    val session by Graph.repo.session.collectAsState()
    val scope = rememberCoroutineScope()
    val perms = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { onDone() }
    LaunchedEffect(Unit) { Graph.ai.refreshStatus(Graph.remote.modelCloudText) }
    Column(
        Modifier.fillMaxSize().background(Snag.Background).statusBarsPadding().navigationBarsPadding()
            .verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Spacer(Modifier.height(24.dp))
        Text("SNAGPROOF", style = MaterialTheme.typography.labelLarge, color = Snag.Tape)
        Text("Walk it once.\nGet a punch list with proof.", style = MaterialTheme.typography.headlineLarge, modifier = Modifier.semantics { heading() })
        Text(
            "Point at the problem and say what's wrong. Items draft on this phone as you talk, even with no signal. " +
                "Cloud checks run when you're back online.",
            style = MaterialTheme.typography.bodyLarge, color = Snag.Secondary,
        )
        ModelStatusCard(progress) { scope.launch { Graph.ai.downloadAndWarm(Graph.remote.modelCloudText) } }
        val ctx = androidx.compose.ui.platform.LocalContext.current
        val onDeviceStt = remember { android.speech.SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx) }
        Text(
            if (onDeviceStt) "Speech: recognised on this phone." else "Speech: on-device recognition isn't available here; the phone's regular recogniser is used (offline when it can).",
            style = MaterialTheme.typography.bodyMedium, color = Snag.Secondary,
        )
        when (val s = session) {
            is Session.Error -> Text(s.message, color = Snag.LookText)
            Session.Loading -> Text("Signing in to the demo project…", color = Snag.Secondary)
            is Session.Ready -> Text("Demo project ready: ${s.project.name}", color = Snag.SignedText, fontWeight = FontWeight.SemiBold)
        }
        Text("Snagproof needs the camera and microphone for walks.", style = MaterialTheme.typography.bodyMedium, color = Snag.Secondary)
        Button(
            onClick = { perms.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)) },
            modifier = Modifier.fillMaxWidth().height(64.dp),
        ) { Text("Try the demo project", style = MaterialTheme.typography.titleMedium) }
    }
}

/** Waiting-for-signal / checked state for an item's cloud check. */
fun checkPill(item: Item, pendingKeys: Set<String>, offline: Boolean): PillKind? = when {
    item.verification != null -> PillKind.CHECKED
    "T4-${item.id}" in pendingKeys || "T2-${item.id}" in pendingKeys -> if (offline) PillKind.QUEUED else PillKind.CHECKING
    else -> null
}

@Composable
fun PunchListScreen(onCapture: () -> Unit, onItem: (String) -> Unit, onProcessing: () -> Unit, onSettings: () -> Unit) {
    val session by Graph.repo.session.collectAsState()
    val scope = rememberCoroutineScope()
    val project = (session as? Session.Ready)?.project
    val itemsFlow = remember(project?.id) { project?.let { Graph.repo.itemsFlow(it.id) } ?: emptyFlow() }
    val items by itemsFlow.collectAsState(initial = emptyList())
    val pending by Graph.queue.tasks.collectAsState()
    val real by Graph.signals.realConnectivity.collectAsState()
    val sim by Graph.debug.simulateOffline.collectAsState()
    val conn = if (sim) Connectivity.OFFLINE else real
    val pendingKeys = pending.map { it.key }.toSet()

    Column(Modifier.fillMaxSize().background(Snag.Background).statusBarsPadding()) {
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Punch list", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
                Text(project?.name ?: "Snagproof", color = Snag.Secondary)
            }
            IconButton(onClick = onProcessing, modifier = Modifier.size(48.dp)) {
                Icon(Icons.Filled.Insights, contentDescription = "How this walk was processed")
            }
            IconButton(onClick = onSettings, modifier = Modifier.size(48.dp)) {
                Icon(Icons.Filled.Settings, contentDescription = "Settings")
            }
        }
        SignalBar(conn, pending.size, sim)
        if (conn == Connectivity.OFFLINE) {
            Text(
                "Offline. Changes save on this phone and sync when you have signal.",
                Modifier.fillMaxWidth().background(Snag.QueuedBg).padding(horizontal = 16.dp, vertical = 6.dp),
                color = Snag.QueuedFg, style = MaterialTheme.typography.bodyMedium,
            )
        }
        Box(Modifier.weight(1f)) {
            when {
                session is Session.Error -> Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text((session as Session.Error).message, color = Snag.LookText)
                    Button(onClick = { scope.launch { Graph.repo.start() } }, modifier = Modifier.height(48.dp)) { Text("Try again") }
                }
                session is Session.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                items.isEmpty() -> Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("No items yet.", style = MaterialTheme.typography.titleLarge)
                    Text("Start a walk, point at a problem and say what's wrong.", color = Snag.Secondary)
                }
                else -> {
                    val review = items.filter { it.status == "needs_review" }
                    val byRoom = items.filter { it.status != "needs_review" }.groupBy { it.room ?: "No room" }
                    LazyColumn(contentPadding = PaddingValues(12.dp, 12.dp, 12.dp, 100.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (review.isNotEmpty()) {
                            item { SectionHeader("Needs a look first (${review.size})") }
                            items(review, key = { it.id }) { ItemRow(it, checkPill(it, pendingKeys, conn == Connectivity.OFFLINE)) { onItem(it.id) } }
                        }
                        byRoom.forEach { (room, list) ->
                            item(key = "h-$room") { SectionHeader("$room (${list.size})") }
                            items(list, key = { it.id }) { ItemRow(it, checkPill(it, pendingKeys, conn == Connectivity.OFFLINE)) { onItem(it.id) } }
                        }
                    }
                }
            }
            Button(
                onClick = onCapture,
                enabled = project != null,
                modifier = Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(16.dp).fillMaxWidth().height(64.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Snag.Text),
            ) {
                Icon(Icons.Filled.Videocam, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text("Start a walk", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.width(8.dp))
                Icon(Icons.Filled.Mic, contentDescription = null)
            }
        }
    }
}

@Composable
fun SectionHeader(text: String) {
    Text(text, style = MaterialTheme.typography.titleMedium, color = Snag.Secondary, modifier = Modifier.padding(top = 8.dp, start = 4.dp).semantics { heading() })
}

@Composable
fun ItemRow(item: Item, check: PillKind?, onClick: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = Snag.Surface),
        modifier = Modifier.fillMaxWidth().clickable(onClickLabel = "Open item ${item.number}", onClick = onClick),
    ) {
        Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            EvidenceImage(item.localPath, item.frameUrl, "Evidence photo for item ${item.number}", Modifier.size(72.dp), pointingPath = item.localPointingPath, pointer = item.pointer)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TapeTab(item.number)
                    Spacer(Modifier.width(8.dp))
                    Text(item.title, style = MaterialTheme.typography.titleMedium, maxLines = 2)
                }
                Text("${tradeLabel(item.trade)} · ${item.room ?: "No room"}", color = Snag.Secondary, style = MaterialTheme.typography.bodyMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (item.status == "needs_review") StatusPill(item.status)
                    val d = item.draftedBy
                    InferencePill(pillKindFor(d?.inferenceSource), d?.latencyMs, d?.routerExplain, d?.model, small = true)
                    check?.let { InferencePill(it, small = true) }
                }
            }
        }
    }
}

@Composable
fun BackRow(title: String, onBack: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(4.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = onBack, modifier = Modifier.size(48.dp)) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
        }
        Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
    }
}

@Composable
fun SmallOutlined(text: String, onClick: () -> Unit) {
    OutlinedButton(onClick = onClick, modifier = Modifier.height(48.dp)) { Text(text) }
}
