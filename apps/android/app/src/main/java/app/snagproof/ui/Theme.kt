@file:OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)

package app.snagproof.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import app.snagproof.android.R

/**
 * Design tokens from packages/shared/design/tokens.json ("Tape and Primer, with redline marks").
 * Ground, text and hairline colours switch for Sun mode (contrast ≥ 7:1).
 */
object Snag {
    var sunMode by mutableStateOf(false)

    val Background: Color get() = if (sunMode) Color(0xFFFFFFFF) else Color(0xFFF6F3EE) // primer
    val Surface: Color get() = if (sunMode) Color(0xFFFFFFFF) else Color(0xFFFDFBF9) // sheet
    val Joint = Color(0xFFEAE5E0)
    val Text: Color get() = if (sunMode) Color(0xFF0E0C0A) else Color(0xFF1F1C19) // graphite
    val Secondary: Color get() = if (sunMode) Color(0xFF3A3632) else Color(0xFF5F5A55) // pencil
    val Line: Color get() = if (sunMode) Color(0xFF8E8780) else Color(0xFFD5D0CA) // hairline
    val Core = Color(0xFF282622)
    val OnCore = Color(0xFFF3F1EC)
    val OnCoreQuiet = Color(0xFFB5B0A8)

    val TapeTab = Color(0xFF6CB2EC) // tape fill, graphite numeral
    val Tape = Color(0xFF1A57AD) // tape ink: links, focus, progress
    val Redline = Color(0xFFD23E47) // defects only
    val RedlineText = Color(0xFFB71824)
    val Signed = Color(0xFF147F17)
    val SignedText = Color(0xFF036819)
    val LookFill = Color(0xFFFF9044) // needs a look (hi-vis orange)
    val LookText = Color(0xFFA53E00)

    // Inference pills: icon + word + colour, never colour alone.
    val OnDeviceBg = Color(0xFFCFF846); val OnDeviceFg = Color(0xFF3B5700)
    val CloudBg = Color(0xFFD9EAFF); val CloudFg = Color(0xFF1E4798)
    val QueuedBg = Color(0xFFDFDEDB); val QueuedFg = Color(0xFF4F4D47)
    val RulesBg = Color(0xFFEBCFAD); val RulesFg = Color(0xFF6A4723)
}

private fun archivo(weight: Int, width: Float) = Font(
    R.font.archivo,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight), FontVariation.width(width)),
)

private fun martian(weight: Int) = Font(
    R.font.martian_mono,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight), FontVariation.width(87.5f)),
)

/** Archivo expanded (wdth 125) for titles. */
val ArchivoExpanded = FontFamily(archivo(800, 125f), archivo(850, 125f))
val ArchivoPushed = FontFamily(archivo(750, 112f))
val ArchivoText = FontFamily(archivo(400, 100f), archivo(550, 100f), archivo(650, 100f), archivo(700, 100f))
/** Martian Mono for pills and readouts. */
val MartianMono = FontFamily(martian(500), martian(600))
/** Tape tab numerals. */
val Marker = FontFamily(Font(R.font.permanent_marker))

private fun type() = Typography(
    headlineLarge = TextStyle(fontFamily = ArchivoExpanded, fontWeight = FontWeight(850), fontSize = 34.sp, lineHeight = 36.sp, letterSpacing = (-0.02).em),
    headlineMedium = TextStyle(fontFamily = ArchivoExpanded, fontWeight = FontWeight(800), fontSize = 28.sp, lineHeight = 32.sp, letterSpacing = (-0.01).em),
    titleLarge = TextStyle(fontFamily = ArchivoPushed, fontWeight = FontWeight(750), fontSize = 22.sp, lineHeight = 28.sp),
    titleMedium = TextStyle(fontFamily = ArchivoText, fontWeight = FontWeight(650), fontSize = 17.sp, lineHeight = 22.sp),
    bodyLarge = TextStyle(fontFamily = ArchivoText, fontWeight = FontWeight(400), fontSize = 16.sp, lineHeight = 23.sp),
    bodyMedium = TextStyle(fontFamily = ArchivoText, fontWeight = FontWeight(400), fontSize = 14.sp, lineHeight = 19.sp),
    labelLarge = TextStyle(fontFamily = ArchivoText, fontWeight = FontWeight(650), fontSize = 16.sp),
    labelMedium = TextStyle(fontFamily = MartianMono, fontWeight = FontWeight(500), fontSize = 13.sp, letterSpacing = 0.04.em),
    labelSmall = TextStyle(fontFamily = MartianMono, fontWeight = FontWeight(600), fontSize = 13.sp, letterSpacing = 0.01.em),
)

@Composable
fun SnagTheme(content: @Composable () -> Unit) {
    val colors = lightColorScheme(
        primary = Snag.Text, // graphite: primary button fill
        onPrimary = Snag.Surface,
        secondary = Snag.Tape,
        onSecondary = Color.White,
        tertiary = Snag.Tape,
        background = Snag.Background,
        onBackground = Snag.Text,
        surface = Snag.Surface,
        onSurface = Snag.Text,
        surfaceVariant = Snag.Joint,
        onSurfaceVariant = Snag.Secondary,
        surfaceContainerHighest = Snag.Joint,
        error = Snag.LookText,
        outline = Snag.Line,
        outlineVariant = Snag.Line,
    )
    MaterialTheme(colorScheme = colors, typography = type(), content = content)
}
