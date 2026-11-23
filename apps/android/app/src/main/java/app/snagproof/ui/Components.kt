package app.snagproof.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.HourglassTop
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.Straighten
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.foundation.layout.heightIn
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.layout.Arrangement as Arr
import androidx.compose.material.icons.filled.SignalCellularAlt
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.snagproof.ai.ModelProgress
import app.snagproof.router.Connectivity
import app.snagproof.router.ModelState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.net.URL

enum class PillKind { ON_DEVICE, CLOUD, QUEUED, RULES, CHECKING, CHECKED }

fun pillKindFor(source: String?): PillKind = when (source) {
    "on_device" -> PillKind.ON_DEVICE
    "in_cloud" -> PillKind.CLOUD
    "queued" -> PillKind.QUEUED
    else -> PillKind.RULES
}

/** On device / Cloud / Waiting for signal / Rules. Tap for "Why here?". */
@Composable
fun InferencePill(
    kind: PillKind,
    latencyMs: Long? = null,
    explain: String? = null,
    model: String? = null,
    small: Boolean = false,
) {
    val (bg, fg, icon, word) = when (kind) {
        PillKind.ON_DEVICE -> Quad(Snag.OnDeviceBg, Snag.OnDeviceFg, Icons.Filled.Memory, "On device")
        PillKind.CLOUD -> Quad(Snag.CloudBg, Snag.CloudFg, Icons.Filled.Cloud, "Cloud")
        PillKind.QUEUED -> Quad(Snag.QueuedBg, Snag.QueuedFg, Icons.Outlined.Schedule, "Waiting for signal")
        PillKind.RULES -> Quad(Snag.RulesBg, Snag.RulesFg, Icons.Filled.Straighten, "Rules (no AI)")
        PillKind.CHECKING -> Quad(Snag.CloudBg, Snag.CloudFg, Icons.Filled.Cloud, "Checking…")
        PillKind.CHECKED -> Quad(Snag.CloudBg, Snag.CloudFg, Icons.Filled.CloudDone, "Cloud · checked")
    }
    val label = if (latencyMs != null && latencyMs > 0) "$word · ${fmtSecs(latencyMs)}" else word
    var open by remember { mutableStateOf(false) }
    Row(
        Modifier
            .clip(RoundedCornerShape(50))
            .background(bg)
            .then(if (kind == PillKind.QUEUED) Modifier.dashedBorder(fg, 999.dp) else Modifier)
            .then(if (explain != null) Modifier.clickable { open = true } else Modifier)
            .defaultMinSize(minHeight = if (small) 28.dp else 36.dp)
            .padding(horizontal = if (small) 8.dp else 12.dp, vertical = 4.dp)
            .semantics { contentDescription = "Inference: $label" + (explain?.let { ". $it" } ?: "") },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = fg, modifier = Modifier.size(if (small) 14.dp else 18.dp))
        Spacer(Modifier.width(6.dp))
        Text(label, color = fg, fontFamily = MartianMono, fontWeight = FontWeight(600), fontSize = if (small) 12.sp else 13.sp, maxLines = 1)
    }
    if (open && explain != null) {
        AlertDialog(
            onDismissRequest = { open = false },
            confirmButton = { TextButton(onClick = { open = false }) { Text("Done") } },
            title = { Text("Why here?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(explain, style = MaterialTheme.typography.bodyLarge)
                    model?.let { Text("Model: $it", color = Snag.Secondary) }
                    if (latencyMs != null && latencyMs > 0) Text("Took ${fmtSecs(latencyMs)}", color = Snag.Secondary)
                }
            },
        )
    }
}

private data class Quad(val bg: Color, val fg: Color, val icon: ImageVector, val word: String)

fun fmtSecs(ms: Long): String = if (ms < 1000) "$ms ms" else "%.1f s".format(ms / 1000.0)

/** Painter's-tape item number. */
@Composable
fun TapeTab(number: Int, modifier: Modifier = Modifier) {
    Box(
        modifier
            .background(Snag.TapeTab, RoundedCornerShape(2.dp))
            .defaultMinSize(minWidth = 40.dp, minHeight = 30.dp)
            .padding(horizontal = 8.dp, vertical = 2.dp)
            .semantics { contentDescription = "Item $number" },
        contentAlignment = Alignment.Center,
    ) {
        Text("$number", color = Color(0xFF1F1C19), fontFamily = Marker, fontSize = 19.sp)
    }
}

@Composable
fun StatusPill(status: String) {
    val (bg, fg, word) = when (status) {
        "needs_review" -> Triple(Snag.LookFill, Color(0xFF1F1C19), "Needs a look")
        "closed" -> Triple(Snag.Signed, Color(0xFFFDFBF9), "Signed off")
        else -> Triple(Snag.Joint, Color(0xFF1F1C19), "Open")
    }
    Row(
        Modifier.clip(RoundedCornerShape(999.dp)).background(bg).padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (status == "needs_review") {
            Icon(Icons.Filled.Warning, contentDescription = null, tint = fg, modifier = Modifier.size(14.dp))
            Spacer(Modifier.width(4.dp))
        }
        Text(word, color = fg, fontFamily = MartianMono, fontWeight = FontWeight(600), fontSize = 12.sp)
    }
}

/** Connectivity plus pending cloud work: "3 checks waiting for signal". */
@Composable
fun SignalBar(connectivity: Connectivity, pending: Int, simulated: Boolean) {
    val offline = connectivity == Connectivity.OFFLINE
    val bg = if (offline) Snag.QueuedBg else Snag.Joint
    val fg = if (offline) Snag.QueuedFg else Snag.Text
    val conn = when {
        offline && simulated -> "Offline (simulated)"
        offline -> "No signal"
        connectivity == Connectivity.METERED -> "Mobile data"
        else -> "Online"
    }
    val queue = when {
        pending == 0 -> "All checks done"
        offline -> "$pending ${if (pending == 1) "check" else "checks"} waiting for signal"
        else -> "Checking $pending in the cloud"
    }
    Row(
        Modifier.fillMaxWidth().background(bg).then(if (offline) Modifier.dashedBorder(fg, 0.dp) else Modifier)
            .heightIn(min = 40.dp).padding(horizontal = 16.dp, vertical = 8.dp)
            .semantics(mergeDescendants = true) {},
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SignalBars(if (offline) 0 else if (connectivity == Connectivity.METERED) 3 else 4, fg)
        Spacer(Modifier.width(8.dp))
        Text(conn, color = fg, fontWeight = FontWeight(600), style = MaterialTheme.typography.labelMedium)
        Spacer(Modifier.weight(1f))
        Text(queue, color = fg, style = MaterialTheme.typography.labelMedium)
    }
}

/** On-device model status, download progress and warm-up. */
@Composable
fun ModelStatusCard(progress: ModelProgress, onDownload: () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = Snag.Surface), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Memory, contentDescription = null, tint = Snag.Text)
                Spacer(Modifier.width(8.dp))
                Text("On-device model (Gemini Nano)", style = MaterialTheme.typography.titleMedium)
            }
            when (progress) {
                ModelProgress.Checking -> { Text("Checking this phone…"); LinearProgressIndicator(Modifier.fillMaxWidth()) }
                ModelProgress.Ready -> Text("Ready. Items draft on this phone, even with no signal.", color = Snag.SignedText, fontWeight = FontWeight.SemiBold)
                ModelProgress.WarmingUp -> { Text("Warming up the model…"); LinearProgressIndicator(Modifier.fillMaxWidth()) }
                is ModelProgress.Downloading -> {
                    Text("Getting the on-device model ready (Wi-Fi recommended). ${progress.bytes / (1024 * 1024)} MB so far")
                    LinearProgressIndicator(Modifier.fillMaxWidth())
                }
                is ModelProgress.Failed -> {
                    Text("Download didn't finish: ${progress.message}", color = Snag.LookText)
                    Button(onClick = onDownload, modifier = Modifier.height(48.dp)) { Text("Try again") }
                }
                is ModelProgress.Status -> when (progress.state) {
                    ModelState.DOWNLOADABLE -> {
                        Text("This phone can run Gemini Nano. Download it once to draft items offline.")
                        Button(onClick = onDownload, modifier = Modifier.height(48.dp)) { Text("Download the model") }
                    }
                    ModelState.DOWNLOADING -> { Text("Downloading the on-device model…"); LinearProgressIndicator(Modifier.fillMaxWidth()) }
                    ModelState.AVAILABLE, ModelState.BUSY -> Text("Ready.", color = Snag.SignedText)
                    else -> Text(
                        "This phone can't run Gemini Nano. Snagproof will use the cloud and queue work when you're offline.",
                        color = Snag.Secondary,
                    )
                }
            }
        }
    }
}

/** Evidence photo from the local file, else from the uploaded frame URL. */
@Composable
fun EvidenceImage(
    localPath: String?,
    url: String?,
    desc: String,
    modifier: Modifier = Modifier,
    preloaded: Bitmap? = null,
    pointingPath: String? = null,
    pointer: Pair<Double, Double>? = null,
) {
    var bmp by remember(localPath, url, pointingPath) { mutableStateOf(preloaded) }
    LaunchedEffect(localPath, url, pointingPath) {
        if (bmp != null) return@LaunchedEffect
        bmp = withContext(Dispatchers.IO) {
            runCatching {
                pointingPath?.takeIf { File(it).exists() }?.let { BitmapFactory.decodeFile(it) }
                    ?: (localPath?.takeIf { File(it).exists() }?.let { BitmapFactory.decodeFile(it) }
                        ?: url?.let { u -> URL(u).openStream().use { BitmapFactory.decodeStream(it) } })
                        ?.let { raw -> pointer?.let { p -> app.snagproof.capture.drawPointer(raw, p.first.toFloat(), p.second.toFloat()) } ?: raw }
            }.getOrNull()
        }
    }
    val b = bmp
    if (b != null) {
        Image(b.asImageBitmap(), contentDescription = desc, contentScale = ContentScale.Crop, modifier = modifier.clip(RoundedCornerShape(8.dp)))
    } else {
        Box(modifier.clip(RoundedCornerShape(8.dp)).background(Snag.Joint), contentAlignment = Alignment.Center) {
            Icon(Icons.Filled.Image, contentDescription = "No photo", tint = Snag.Secondary)
        }
    }
}


/** Dashed edge for queued / offline states (never red). */
fun Modifier.dashedBorder(color: Color, radius: Dp): Modifier = drawBehind {
    val r = radius.toPx().coerceAtMost(size.minDimension / 2)
    drawRoundRect(
        color = color,
        cornerRadius = CornerRadius(r, r),
        style = Stroke(width = 1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx()))),
    )
}

/** Four signal bars; filled up to [level]. */
@Composable
fun SignalBars(level: Int, color: Color) {
    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arr.spacedBy(2.dp), modifier = Modifier.height(16.dp)) {
        for (i in 1..4) {
            Box(
                Modifier.width(4.dp).height((4 * i).dp)
                    .then(if (i <= level) Modifier.background(color) else Modifier.border(1.dp, color.copy(alpha = 0.6f))),
            )
        }
    }
}
