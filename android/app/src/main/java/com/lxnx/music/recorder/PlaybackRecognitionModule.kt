package com.lxnx.music.recorder

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import com.facebook.react.bridge.*
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter

/** Requests originate only from the in-app chooser. No grant survives service shutdown. */
class PlaybackRecognitionModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {
    private val main = Handler(Looper.getMainLooper())
    private var pending: Promise? = null
    private var request = 0
    private val startupTimeout = Runnable { complete("悬浮窗启动超时，请重试") }

    companion object {
        private const val OVERLAY = 48521
        private const val PROJECTION = 48522
        private const val STARTING = 48523
        // Owned by the foreground service only while the RN runtime is alive.
        internal var owner: PlaybackRecognitionModule? = null
            private set
    }

    override fun getName() = "PlaybackRecognition"

    private val listener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (pending == null || requestCode != request) return
            when (requestCode) {
                OVERLAY -> {
                    if (!Settings.canDrawOverlays(context)) complete("未获得悬浮窗权限，请允许显示在其他应用上层")
                    else askProjection(activity)
                }
                PROJECTION -> {
                    if (resultCode != Activity.RESULT_OK || data == null) {
                        complete("未授权采集，悬浮识曲未开启")
                        return
                    }
                    try {
                        request = STARTING
                        owner = this@PlaybackRecognitionModule
                        main.postDelayed(startupTimeout, 10000)
                        context.startForegroundService(Intent(context, PlaybackRecognitionService::class.java)
                            .putExtra("grant", data))
                    } catch (_: Exception) {
                        complete("无法启动悬浮识曲，请在应用前台重试")
                    }
                }
            }
        }
    }

    init { context.addActivityEventListener(listener) }

    private fun askProjection(activity: Activity) {
        try {
            request = PROJECTION
            val manager = activity.getSystemService(MediaProjectionManager::class.java)
            activity.startActivityForResult(manager.createScreenCaptureIntent(), PROJECTION)
        } catch (_: Exception) {
            complete("系统不支持播放音频采集或已限制录制")
        }
    }

    @ReactMethod
    fun enable(promise: Promise) {
        main.post {
            val activity = currentActivity
            when {
                pending != null -> promise.reject("BUSY", "正在申请权限")
                PlaybackRecognitionService.active != null -> promise.resolve(true)
                activity == null || activity.isFinishing -> promise.reject("INACTIVE", "请在应用前台开启悬浮识曲")
                context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED ->
                    promise.reject("DENIED", "缺少系统要求的录音权限")
                else -> {
                    pending = promise
                    if (Settings.canDrawOverlays(context)) askProjection(activity)
                    else try {
                        request = OVERLAY
                        val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:" + context.packageName))
                        activity.startActivityForResult(intent, OVERLAY)
                    } catch (_: Exception) {
                        complete("请在系统设置中允许本应用显示悬浮窗")
                    }
                }
            }
        }
    }

    internal fun complete(error: String? = null) {
        main.removeCallbacks(startupTimeout)
        val promise = pending
        pending = null
        request = 0
        if (error != null) {
            if (owner === this) owner = null
            promise?.reject("UNAVAILABLE", error)
        } else promise?.resolve(true)
    }

    internal fun stopped() {
        if (owner === this) owner = null
        if (pending != null) complete("悬浮识曲已停止")
        emit("PlaybackRecognitionStopped", "")
    }

    internal fun emit(event: String, value: String) {
        if (context.hasActiveReactInstance()) {
            context.getJSModule(RCTDeviceEventEmitter::class.java).emit(event, value)
        }
    }

    internal fun identify(id: String, pcm: String, round: Int, last: Boolean) {
        check(context.hasActiveReactInstance())
        val input = Arguments.createMap().apply {
            putString("id", id)
            putString("pcm", pcm)
            putInt("round", round)
            putBoolean("last", last)
        }
        // Keeps RN timers active while another app is in front, including FFT yields and request timeouts.
        HeadlessJsTaskContext.getInstance(context).startTask(
            HeadlessJsTaskConfig("IdentifyPlayback", input, 45000L, true))
    }

    @ReactMethod
    fun isEnabled(promise: Promise) {
        main.post { promise.resolve(PlaybackRecognitionService.active != null) }
    }

    @ReactMethod
    fun disable() {
        main.post { PlaybackRecognitionService.active?.shutdown() }
    }

    @ReactMethod
    fun fingerprint(id: String, pcm: String, promise: Promise) {
        main.post {
            val service = PlaybackRecognitionService.active
            if (service != null) service.fingerprint(id, pcm, promise)
            else promise.reject("AFP", "悬浮识曲已关闭")
        }
    }

    @ReactMethod
    fun results(id: String, items: ReadableArray, done: Boolean, confirmed: Boolean) {
        val rows = (0 until items.size()).map { index ->
            val item = items.getMap(index)
            BubbleSong(item.getString("title").orEmpty(), item.getString("artist").orEmpty(),
                item.getString("sources").orEmpty(), item.getString("keyword").orEmpty())
        }
        main.post { PlaybackRecognitionService.active?.results(id, rows, done, confirmed) }
    }

    @ReactMethod
    fun finish(id: String, title: String, detail: String) {
        main.post { PlaybackRecognitionService.active?.finish(id, title, detail) }
    }

    override fun invalidate() {
        context.removeActivityEventListener(listener)
        main.post {
            if (owner === this) PlaybackRecognitionService.active?.shutdown()
            complete("识曲会话已结束")
        }
        super.invalidate()
    }
}
