package app.snagproof.router

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SmartRouterTest {

    private fun input(
        task: TaskId = TaskId.T2,
        conn: Connectivity = Connectivity.ONLINE,
        model: ModelState = ModelState.AVAILABLE,
        needs: Needs = Needs(),
        tokens: Int = 500,
        rc: RouterConfig = RouterConfig(),
        battery: Int = 80,
        lowPower: Boolean = false,
        privacy: Boolean = false,
        now: Long = 1_000L,
        backoff: Long? = null,
        foreground: Boolean = true,
    ) = RouteInput(task, conn, battery, lowPower, model, needs, tokens, privacy, rc, now, backoff, foreground)

    private fun d(i: RouteInput) = SmartRouter.decide(i)

    @Test fun killSwitchWinsOverEverything() {
        val r = d(input(rc = RouterConfig(killed = setOf(TaskId.T2), forceCloud = true)))
        assertEquals(Action.SKIP, r.action)
        assertEquals(ReasonCode.KILLED, r.reason)
        assertEquals("Turned off by your admin", r.explain)
    }

    @Test fun forceCloudOnlineCallsCloudOnly() {
        val r = d(input(rc = RouterConfig(forceCloud = true)))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_IN_CLOUD, r.mode)
    }

    @Test fun forceCloudOfflineQueues() {
        val r = d(input(conn = Connectivity.OFFLINE, rc = RouterConfig(forceCloud = true)))
        assertEquals(Action.QUEUE, r.action)
        assertEquals(ReasonCode.FORCED_CLOUD, r.reason)
    }

    @Test fun audioNeedsCloud() {
        val r = d(input(task = TaskId.T0b, needs = Needs(audio = true)))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_IN_CLOUD, r.mode)
        assertEquals(ReasonCode.NEEDS_CLOUD, r.reason)
    }

    @Test fun twoImagesOfflineQueueAsPhotoComparison() {
        val r = d(input(task = TaskId.T7, conn = Connectivity.OFFLINE, needs = Needs(image = 2)))
        assertEquals(Action.QUEUE, r.action)
        assertEquals("Needs the cloud: photo comparison. Waiting for signal", r.explain)
    }

    @Test fun verifyTaskIsCloudOnlyOnline() {
        val r = d(input(task = TaskId.T4, needs = Needs(image = 1)))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_IN_CLOUD, r.mode)
        assertEquals("Needs the cloud: photo check", r.explain)
    }

    @Test fun verifyTaskQueuesOffline() {
        val r = d(input(task = TaskId.T4, conn = Connectivity.OFFLINE, needs = Needs(image = 1)))
        assertEquals(Action.QUEUE, r.action)
    }

    @Test fun tooLongGoesToCloudWhenOnline() {
        val r = d(input(tokens = 5000))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.PREFER_IN_CLOUD, r.mode)
        assertEquals("Too long for on-device", r.explain)
    }

    @Test fun tooLongSummaryOfflineChunks() {
        val r = d(input(task = TaskId.T9, conn = Connectivity.OFFLINE, tokens = 5000))
        assertEquals(Action.CHUNK, r.action)
    }

    @Test fun tooLongDraftOfflineQueues() {
        val r = d(input(conn = Connectivity.OFFLINE, tokens = 5000))
        assertEquals(Action.QUEUE, r.action)
        assertEquals(ReasonCode.TOO_LONG, r.reason)
    }

    @Test fun privateSiteKeepsOnDevice() {
        val r = d(input(privacy = true))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_ON_DEVICE, r.mode)
        assertEquals(ReasonCode.PRIVATE_SITE, r.reason)
    }

    @Test fun privateSiteWithoutModelUsesRulesForT1() {
        val r = d(input(task = TaskId.T1, privacy = true, model = ModelState.UNAVAILABLE))
        assertEquals(Action.FALLBACK_RULES, r.action)
    }

    @Test fun privateSiteWithoutModelQueuesT2() {
        val r = d(input(privacy = true, model = ModelState.DOWNLOADING))
        assertEquals(Action.QUEUE, r.action)
        assertEquals("Private site: waiting for the on-device model", r.explain)
    }

    @Test fun busyBackoffUsesCloudWhenOnline() {
        val r = d(input(model = ModelState.BUSY, now = 1_000, backoff = 5_000))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.PREFER_IN_CLOUD, r.mode)
        assertEquals(ReasonCode.MODEL_BUSY, r.reason)
    }

    @Test fun busyBackoffExpiredFallsThroughToDefault() {
        val r = d(input(model = ModelState.BUSY, now = 9_000, backoff = 5_000))
        assertEquals(Mode.PREFER_ON_DEVICE, r.mode)
        assertEquals(ReasonCode.POLICY, r.reason)
    }

    @Test fun offlineWithModelRunsOnDevice() {
        val r = d(input(conn = Connectivity.OFFLINE))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_ON_DEVICE, r.mode)
        assertEquals("No signal: running on this device", r.explain)
    }

    @Test fun offlineWithoutModelUsesRulesForT1() {
        val r = d(input(task = TaskId.T1, conn = Connectivity.OFFLINE, model = ModelState.UNAVAILABLE))
        assertEquals(Action.FALLBACK_RULES, r.action)
        assertNull(r.mode)
    }

    @Test fun offlineWithoutModelQueuesT2() {
        val r = d(input(conn = Connectivity.OFFLINE, model = ModelState.UNAVAILABLE))
        assertEquals(Action.QUEUE, r.action)
        assertEquals(ReasonCode.OFFLINE, r.reason)
    }

    @Test fun lowBatteryPrefersCloud() {
        val r = d(input(battery = 10))
        assertEquals(Mode.PREFER_IN_CLOUD, r.mode)
        assertEquals("Saving battery", r.explain)
    }

    @Test fun powerSaverPrefersCloud() {
        val r = d(input(lowPower = true))
        assertEquals(ReasonCode.LOW_BATTERY, r.reason)
    }

    @Test fun lowBatteryOfflineStillRunsOnDevice() {
        val r = d(input(conn = Connectivity.OFFLINE, battery = 5))
        assertEquals(Mode.ONLY_ON_DEVICE, r.mode)
    }

    @Test fun defaultPrefersOnDevice() {
        val r = d(input(task = TaskId.T1))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.PREFER_ON_DEVICE, r.mode)
        assertEquals("On this device: fast and private", r.explain)
    }

    @Test fun defaultWithoutModelExplainsCloudFallback() {
        val r = d(input(task = TaskId.T1, model = ModelState.UNAVAILABLE))
        assertEquals(Mode.PREFER_ON_DEVICE, r.mode)
        assertEquals(ReasonCode.MODEL_NOT_READY, r.reason)
    }

    @Test fun remoteConfigRouteOverridesDefault() {
        val rc = RouterConfig(routes = RouterConfig.DEFAULT_ROUTES + (TaskId.T2 to Mode.PREFER_IN_CLOUD))
        assertEquals(Mode.PREFER_IN_CLOUD, d(input(rc = rc)).mode)
    }

    @Test fun forceOnDeviceWithoutModelUsesRulesForT1() {
        val r = d(input(task = TaskId.T1, model = ModelState.UNAVAILABLE, rc = RouterConfig(forceOnDevice = true)))
        assertEquals(Action.FALLBACK_RULES, r.action)
    }

    @Test fun forceOnDeviceDoesNotMoveCloudOnlyTasks() {
        val r = d(input(task = TaskId.T4, needs = Needs(image = 1), rc = RouterConfig(forceOnDevice = true)))
        assertEquals(Mode.ONLY_IN_CLOUD, r.mode)
    }

    @Test fun precheckSkippedWithoutModel() {
        val r = d(input(task = TaskId.T3, model = ModelState.UNAVAILABLE, needs = Needs(image = 1)))
        assertEquals(Action.SKIP, r.action)
    }

    @Test fun backgroundOnDeviceTaskGoesToCloudOrQueue() {
        assertEquals(Mode.ONLY_IN_CLOUD, d(input(foreground = false)).mode)
        assertEquals(Action.QUEUE, d(input(foreground = false, conn = Connectivity.OFFLINE)).action)
    }

    @Test fun tokenEstimateCountsImages() {
        assertEquals(1000 + 3, SmartRouter.estimateTokens(10, images = 1))
        assertEquals(0, SmartRouter.estimateTokens(0))
    }

    // ---- Re-walk tasks ----

    @Test fun t6MatchRunsOnDeviceFirst() {
        val r = d(input(task = TaskId.T6))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.PREFER_ON_DEVICE, r.mode)
    }

    @Test fun t6OfflineWithModelStaysOnDevice() {
        val r = d(input(task = TaskId.T6, conn = Connectivity.OFFLINE))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_ON_DEVICE, r.mode)
    }

    @Test fun t6OfflineWithoutModelWaits() {
        // The capture screen then matches by keywords instead.
        val r = d(input(task = TaskId.T6, conn = Connectivity.OFFLINE, model = ModelState.UNAVAILABLE))
        assertEquals(Action.QUEUE, r.action)
    }

    @Test fun t6PrivateSiteKeptOnDevice() {
        val r = d(input(task = TaskId.T6, privacy = true))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_ON_DEVICE, r.mode)
    }

    @Test fun t7BeforeAfterOnlineIsCloudOnly() {
        val r = d(input(task = TaskId.T7, needs = Needs(image = 2)))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_IN_CLOUD, r.mode)
        assertEquals(ReasonCode.NEEDS_CLOUD, r.reason)
    }

    @Test fun t7BeforeAfterOfflineQueues() {
        val r = d(input(task = TaskId.T7, conn = Connectivity.OFFLINE, needs = Needs(image = 2)))
        assertEquals(Action.QUEUE, r.action)
        assertEquals(Mode.ONLY_IN_CLOUD, r.mode)
        assertEquals("Needs the cloud: photo comparison. Waiting for signal", r.explain)
    }

    @Test fun t7IgnoresForcedOnDevice() {
        val r = d(input(task = TaskId.T7, needs = Needs(image = 2), rc = RouterConfig(forceOnDevice = true)))
        assertEquals(Mode.ONLY_IN_CLOUD, r.mode)
    }

    @Test fun t8ConfirmOfflineQueues() {
        val r = d(input(task = TaskId.T8, conn = Connectivity.OFFLINE, needs = Needs(image = 2)))
        assertEquals(Action.QUEUE, r.action)
    }

    @Test fun t7InBackgroundStillCallsCloudWhenOnline() {
        val r = d(input(task = TaskId.T7, needs = Needs(image = 2), foreground = false))
        assertEquals(Action.CALL, r.action)
        assertEquals(Mode.ONLY_IN_CLOUD, r.mode)
    }
}
