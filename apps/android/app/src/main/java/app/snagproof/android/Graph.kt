package app.snagproof.android

import android.content.Context
import app.snagproof.ai.HybridAi
import app.snagproof.data.PendingQueue
import app.snagproof.data.PendingTask
import app.snagproof.data.RemoteSettings
import app.snagproof.data.Repo
import app.snagproof.device.DebugSettings
import app.snagproof.device.DeviceSignals
import app.snagproof.router.Connectivity
import app.snagproof.router.Needs
import app.snagproof.router.RouteDecision
import app.snagproof.router.RouteInput
import app.snagproof.router.SmartRouter
import app.snagproof.router.TaskId
import app.snagproof.work.CloudTaskWorker
import com.google.firebase.remoteconfig.FirebaseRemoteConfig

/** Process-wide singletons. Built in SnagApp.onCreate. */
object Graph {
    lateinit var app: Context; private set
    lateinit var debug: DebugSettings; private set
    lateinit var signals: DeviceSignals; private set
    lateinit var remote: RemoteSettings; private set
    lateinit var repo: Repo; private set
    lateinit var queue: PendingQueue; private set
    val ai = HybridAi()

    fun init(context: Context) {
        app = context.applicationContext
        debug = DebugSettings(app)
        signals = DeviceSignals(app, debug)
        remote = RemoteSettings(FirebaseRemoteConfig.getInstance())
        repo = Repo(app)
        queue = PendingQueue(app)
    }

    /** One router call with every live input filled in. */
    fun route(task: TaskId, needs: Needs = Needs(), estTokens: Int = 0): RouteDecision = SmartRouter.decide(
        RouteInput(
            task = task,
            connectivity = signals.connectivity(),
            batteryPct = signals.batteryPct(),
            lowPower = signals.lowPower(),
            model = ai.modelState.value,
            needs = needs,
            estTokens = estTokens,
            privacyStrict = repo.project?.privacyStrict ?: false,
            rc = remote.routerConfig(debug.forceCloud.value, debug.forceOnDevice.value),
            nowMs = System.currentTimeMillis(),
            backoffUntilMs = ai.backoffUntilMs,
            foreground = signals.foreground(),
        ),
    )

    fun isOffline(): Boolean = signals.connectivity() == Connectivity.OFFLINE

    fun enqueueCloud(t: PendingTask) {
        queue.add(t)
        CloudTaskWorker.enqueue(app, t)
    }

    /** After "simulate offline" is switched off, kick every waiting task right away. */
    fun kickQueue() {
        queue.tasks.value.forEach { CloudTaskWorker.enqueue(app, it, replace = true) }
    }
}
