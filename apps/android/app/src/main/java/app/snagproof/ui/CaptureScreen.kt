package app.snagproof.ui

import android.Manifest
import android.content.pm.PackageManager
import android.util.Size
import android.view.HapticFeedbackConstants
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.slideInHorizontally
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import app.snagproof.android.Graph
import app.snagproof.capture.CaptureViewModel
import app.snagproof.capture.DraftCard
import app.snagproof.capture.SpeechLoop
import app.snagproof.data.tradeLabel
import app.snagproof.data.SEVERITY_LABEL
import app.snagproof.router.Connectivity
import java.util.concurrent.Executors

@Composable
fun CaptureScreen(onDone: (walked: Boolean) -> Unit, onItem: (String) -> Unit) {
    val vm: CaptureViewModel = viewModel()
    val ui by vm.ui.collectAsState()
    val ctx = LocalContext.current
    val view = LocalView.current
    val project = Graph.repo.project
    val pending by Graph.queue.tasks.collectAsState()
    val real by Graph.signals.realConnectivity.collectAsState()
    val sim by Graph.debug.simulateOffline.collectAsState()
    val conn = if (sim) Connectivity.OFFLINE else real

    fun granted(p: String) = ContextCompat.checkSelfPermission(ctx, p) == PackageManager.PERMISSION_GRANTED
    var camOk by remember { mutableStateOf(granted(Manifest.permission.CAMERA)) }
    var micOk by remember { mutableStateOf(granted(Manifest.permission.RECORD_AUDIO)) }
    val perms = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        camOk = granted(Manifest.permission.CAMERA); micOk = granted(Manifest.permission.RECORD_AUDIO)
    }
    LaunchedEffect(Unit) {
        if (!camOk || !micOk) perms.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        Graph.ai.warmUp(Graph.remote.modelCloudText) // PLAN §6.1: warm up when Capture opens
    }

    val speech = remember {
        SpeechLoop(ctx, onPartial = vm::setPartial, onFinal = vm::onUtterance, onState = vm::setSttState)
    }
    LaunchedEffect(ui.recording, micOk) {
        if (ui.recording && micOk) speech.start() else speech.stop()
    }
    DisposableEffect(Unit) { onDispose { speech.stop() } }

    LaunchedEffect(Unit) {
        vm.announce.collect { msg ->
            @Suppress("DEPRECATION") view.announceForAccessibility(msg)
            view.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
        }
    }

    Column(Modifier.fillMaxSize().background(Color.Black).statusBarsPadding().navigationBarsPadding().imePadding()) {
        SignalBar(conn, pending.size, sim)
        WalkKindSwitch(ui.rewalk, ui.openItems.size, ui.loadingOpen, vm::setWalkKind)
        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (camOk) {
                CameraPreview(vm)
                HandOverlay(ui.tip, ui.holding, ui.frameAspect)
            } else Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("Camera permission needed to capture evidence photos.", color = Color.White, modifier = Modifier.padding(24.dp))
            }
            // Room chips.
            Row(
                Modifier.align(Alignment.TopStart).fillMaxWidth().horizontalScroll(rememberScrollState()).padding(8.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                project?.rooms?.forEach { r ->
                    FilterChip(
                        selected = ui.room == r,
                        onClick = { vm.setRoom(r) },
                        label = { Text(r) },
                        modifier = Modifier.heightIn(min = 48.dp),
                        colors = FilterChipDefaults.filterChipColors(
                            containerColor = Color.White.copy(alpha = 0.85f), selectedContainerColor = Snag.TapeTab,
                            selectedLabelColor = Color(0xFF1F1C19),
                        ),
                    )
                }
            }
            // Live caption strip.
            Column(
                Modifier.align(Alignment.BottomStart).fillMaxWidth().background(Color.Black.copy(alpha = 0.6f)).padding(12.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
            ) {
                val last = ui.lines.lastOrNull()
                if (ui.partial.isNotBlank()) Text(ui.partial, color = Color.White, style = MaterialTheme.typography.bodyLarge)
                else if (last != null) Text("“${last.text}” · ${last.tag}", color = Color.White, style = MaterialTheme.typography.bodyLarge)
                else if (ui.rewalk) Text("Point at an item and say if it's fixed: \"kitchen knob, fixed\".", color = Color.White, style = MaterialTheme.typography.bodyLarge)
                else Text("Point at the problem and say what's wrong.", color = Color.White, style = MaterialTheme.typography.bodyLarge)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (ui.recording) ui.sttState.ifBlank { "Listening" } else "Paused",
                        color = Color(0xFFB8C2CC), style = MaterialTheme.typography.labelMedium,
                    )
                    Spacer(Modifier.weight(1f))
                    ui.lastPill?.let { InferencePill(pillKindFor(it.source), it.latencyMs, it.explain, it.model, small = true) }
                }
                if (ui.working > 0) LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 4.dp), color = Snag.TapeTab)
            }
        }
        // Re-walk checks: matched item, before/after, and whether the fix holds up.
        if (ui.rewalk && ui.rechecks.isNotEmpty()) {
            RecheckHeader(ui.rechecks.size)
            LazyRow(
                Modifier.fillMaxWidth().background(Snag.Background),
                contentPadding = PaddingValues(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(ui.rechecks, key = { it.key }) { c -> RecheckCardView(c) }
            }
        }
        // Drafted items slide in.
        if (ui.cards.isNotEmpty()) {
            LazyRow(
                Modifier.fillMaxWidth().background(Snag.Background),
                contentPadding = PaddingValues(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(ui.cards, key = { it.itemId }) { c ->
                    var shown by remember { mutableStateOf(false) }
                    LaunchedEffect(Unit) { shown = true }
                    AnimatedVisibility(shown, enter = slideInHorizontally { -it }) { DraftedItemCard(c) { onItem(c.itemId) } }
                }
            }
        }
        // Type instead (works without a microphone, e.g. on an emulator).
        var typed by remember { mutableStateOf("") }
        Row(Modifier.fillMaxWidth().background(Snag.Surface).padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = typed, onValueChange = { typed = it }, singleLine = true,
                placeholder = { Text("Type instead: \"outlet cover cracked\"") },
                modifier = Modifier.weight(1f),
            )
            IconButton(
                onClick = { if (typed.isNotBlank()) { vm.onTyped(typed); typed = "" } },
                modifier = Modifier.size(56.dp),
            ) { Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Add what I typed") }
        }
        Row(
            Modifier.fillMaxWidth().background(Snag.Surface).padding(12.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Button(
                onClick = { vm.setRecording(!ui.recording) },
                shape = CircleShape,
                colors = ButtonDefaults.buttonColors(containerColor = if (ui.recording) Snag.Tape else Snag.Text),
                modifier = Modifier.size(72.dp).semantics { contentDescription = if (ui.recording) "Pause listening" else "Start listening" },
                contentPadding = PaddingValues(0.dp),
            ) { Icon(if (ui.recording) Icons.Filled.Pause else Icons.Filled.Mic, contentDescription = null, modifier = Modifier.size(32.dp)) }
            Column(Modifier.weight(1f)) {
                Text(if (ui.recording) "Recording" else "Tap to listen", fontWeight = FontWeight.Bold)
                Text(
                    if (ui.rewalk) "${ui.rechecks.size} checked · ${ui.openItems.size} open · room: ${ui.room ?: "not set"}"
                    else "${ui.cards.size} items this walk · room: ${ui.room ?: "not set"}",
                    color = Snag.Secondary, style = MaterialTheme.typography.bodyMedium,
                )
            }
            Button(
                onClick = { vm.finishWalk(); onDone(ui.walkId != null) },
                modifier = Modifier.height(64.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Snag.Text),
            ) {
                Icon(Icons.Filled.Check, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text("Done")
            }
        }
    }
}

@Composable
private fun CameraPreview(vm: CaptureViewModel) {
    val ctx = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val executor = remember { Executors.newSingleThreadExecutor() }
    var error by remember { mutableStateOf<String?>(null) }
    DisposableEffect(Unit) { onDispose { executor.shutdown() } }
    AndroidView(
        factory = { c ->
            PreviewView(c).also { pv ->
                pv.contentDescription = "Camera view"
                val future = ProcessCameraProvider.getInstance(c)
                future.addListener({
                    try {
                        val provider = future.get()
                        val ratio = ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).build()
                        val preview = Preview.Builder().setResolutionSelector(ratio).build().also { it.surfaceProvider = pv.surfaceProvider }
                        val analysis = ImageAnalysis.Builder()
                            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                            .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
                            .setResolutionSelector(
                                ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).setResolutionStrategy(
                                    ResolutionStrategy(Size(1280, 960), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER),
                                ).build(),
                            )
                            .build().also { it.setAnalyzer(executor, vm::onFrame) }
                        provider.unbindAll()
                        provider.bindToLifecycle(owner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
                    } catch (t: Throwable) {
                        error = "Another app is using the camera, or this phone has no back camera."
                    }
                }, ContextCompat.getMainExecutor(ctx))
            }
        },
        modifier = Modifier.fillMaxSize(),
    )
    error?.let { Text(it, color = Color.White, modifier = Modifier.padding(24.dp)) }
}

@Composable
fun DraftedItemCard(c: DraftCard, onClick: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = Snag.Surface),
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier.width(300.dp).clickable(onClickLabel = "Open item ${c.number}", onClick = onClick),
    ) {
        Row(Modifier.padding(10.dp)) {
            EvidenceImage(null, null, "Evidence photo for item ${c.number}", Modifier.size(84.dp), preloaded = c.thumb)
            Spacer(Modifier.width(10.dp))
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TapeTab(c.number)
                    Spacer(Modifier.width(6.dp))
                    if (c.status == "needs_review") StatusPill(c.status)
                }
                Text(c.title, style = MaterialTheme.typography.titleMedium, maxLines = 2)
                Text(
                    "${tradeLabel(c.trade)} · ${c.room ?: "No room"} · ${SEVERITY_LABEL[c.severity] ?: c.severity}",
                    color = Snag.Secondary, style = MaterialTheme.typography.bodyMedium, maxLines = 1,
                )
                InferencePill(pillKindFor(c.pill.source), c.pill.latencyMs, c.pill.explain, c.pill.model, small = true)
            }
        }
    }
}

/** Live fingertip dot over the preview (PreviewView FILL_CENTER mapping); a tape tab appears while holding. */
@Composable
private fun HandOverlay(tip: Pair<Float, Float>?, holding: Boolean, frameAspect: Float) {
    if (tip == null) return
    androidx.compose.foundation.Canvas(Modifier.fillMaxSize()) {
        val vw = size.width; val vh = size.height
        val iw: Float; val ih: Float
        if (frameAspect > vw / vh) { ih = vh; iw = vh * frameAspect } else { iw = vw; ih = vw / frameAspect }
        val ox = (vw - iw) / 2f; val oy = (vh - ih) / 2f
        val c = androidx.compose.ui.geometry.Offset(ox + tip.first * iw, oy + tip.second * ih)
        val r = 14.dp.toPx()
        drawCircle(Color.White, r, c, style = androidx.compose.ui.graphics.drawscope.Stroke(width = 7.dp.toPx()))
        drawCircle(Color(0xFF1A57AD), r, c, style = androidx.compose.ui.graphics.drawscope.Stroke(width = 4.dp.toPx()))
        drawCircle(Color(0xFF1A57AD), r * 0.3f, c)
        if (holding) {
            drawRect(Snag.TapeTab, topLeft = androidx.compose.ui.geometry.Offset(c.x + r + 6.dp.toPx(), c.y - 12.dp.toPx()),
                size = androidx.compose.ui.geometry.Size(28.dp.toPx(), 22.dp.toPx()))
        }
    }
}
