package app.snagproof.android

import android.app.Application
import android.content.Context
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory

class SnagApp : Application() {
    override fun onCreate() {
        super.onCreate()
        val app = FirebaseApp.initializeApp(this) ?: FirebaseApp.getInstance()
        installAppCheck(app)
        Graph.init(this)
        Graph.remote.fetch()
    }

    /** App Check first, before any other Firebase call. Debug and judge builds use the registered debug token. */
    private fun installAppCheck(app: FirebaseApp) {
        val appCheck = FirebaseAppCheck.getInstance(app)
        if (BuildConfig.USE_DEBUG_APPCHECK) {
            val token = BuildConfig.APPCHECK_DEBUG_TOKEN
            if (token.isNotBlank()) {
                // The debug provider reads its secret from this SharedPreferences file
                // (StorageHelper in firebase-appcheck-debug): name "com.google.firebase.appcheck.debug.store.<persistenceKey>",
                // key "com.google.firebase.appcheck.debug.DEBUG_SECRET". Seed it with the pre-registered token.
                getSharedPreferences("com.google.firebase.appcheck.debug.store.${app.persistenceKey}", Context.MODE_PRIVATE)
                    .edit().putString("com.google.firebase.appcheck.debug.DEBUG_SECRET", token).commit()
                Log.i(TAG, "App Check: debug provider with the build's registered debug token")
            } else {
                Log.w(TAG, "App Check: no appcheck.debugToken in local.properties; the debug provider will log a new token to register")
            }
            appCheck.installAppCheckProviderFactory(DebugAppCheckProviderFactory.getInstance())
        } else {
            appCheck.installAppCheckProviderFactory(PlayIntegrityAppCheckProviderFactory.getInstance())
        }
    }

    companion object { const val TAG = "Snagproof" }
}
