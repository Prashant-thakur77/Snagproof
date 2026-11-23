package app.snagproof.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.lifecycleScope
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import app.snagproof.ui.CaptureScreen
import app.snagproof.ui.ItemDetailScreen
import app.snagproof.ui.OnboardingScreen
import app.snagproof.ui.ProcessingScreen
import app.snagproof.ui.PunchListScreen
import app.snagproof.ui.SettingsScreen
import app.snagproof.ui.SnagTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        lifecycleScope.launch { Graph.repo.start() }
        setContent { SnagTheme { AppNav() } }
    }

    override fun onResume() {
        super.onResume()
        // PLAN §6.1: poll the on-device model status at launch and on resume.
        lifecycleScope.launch { Graph.ai.refreshStatus(Graph.remote.modelCloudText) }
    }
}

@Composable
fun AppNav() {
    val nav = rememberNavController()
    val onboarded by Graph.debug.onboarded.collectAsState()
    val sun by Graph.debug.sunMode.collectAsState()
    LaunchedEffect(sun) { app.snagproof.ui.Snag.sunMode = sun }
    NavHost(nav, startDestination = if (onboarded) "list" else "onboarding") {
        composable("onboarding") {
            OnboardingScreen(onDone = {
                Graph.debug.setOnboarded(true)
                nav.navigate("list") { popUpTo("onboarding") { inclusive = true } }
            })
        }
        composable("list") {
            PunchListScreen(
                onCapture = { nav.navigate("capture") },
                onItem = { nav.navigate("item/$it") },
                onProcessing = { nav.navigate("processing") },
                onSettings = { nav.navigate("settings") },
            )
        }
        composable("capture") {
            CaptureScreen(
                onDone = { walked -> if (walked) nav.navigate("processing") { popUpTo("list") } else nav.popBackStack() },
                onItem = { nav.navigate("item/$it") },
            )
        }
        composable("item/{id}") { e ->
            ItemDetailScreen(e.arguments?.getString("id") ?: "", onBack = { nav.popBackStack() })
        }
        composable("processing") { ProcessingScreen(onBack = { nav.popBackStack() }) }
        composable("settings") { SettingsScreen(onBack = { nav.popBackStack() }) }
    }
}
