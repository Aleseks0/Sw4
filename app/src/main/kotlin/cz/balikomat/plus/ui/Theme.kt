package cz.balikomat.plus.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object Palette {
    val Ground = Color(0xFFF5F3EE)
    val Ink = Color(0xFF16201E)
    val Muted = Color(0xFF55605C)
    val Line = Color(0xFFDAD6CC)
    val Teal = Color(0xFF0B6B5D)
    val TealSoft = Color(0xFFDDEFEB)
    val TealInk = Color(0xFF0B5448)
    val AmberSoft = Color(0xFFFCE8C8)
    val AmberInk = Color(0xFF6E3A04)
    val GraySoft = Color(0xFFE6E6E1)
    val GrayInk = Color(0xFF343C39)
}

private val scheme = lightColorScheme(
    primary = Palette.Teal,
    onPrimary = Color.White,
    background = Palette.Ground,
    onBackground = Palette.Ink,
    surface = Color.White,
    onSurface = Palette.Ink,
    surfaceVariant = Palette.GraySoft,
    outline = Palette.Line,
)

@Composable
fun BalikomatTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = scheme, content = content)
}
