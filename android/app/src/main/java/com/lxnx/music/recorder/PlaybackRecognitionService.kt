package com.lxnx.music.recorder

import android.app.*
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.*
import android.provider.Settings
import android.util.Base64
import android.widget.Toast
import com.facebook.react.bridge.Promise
import com.lxnx.music.MainActivity
import com.lxnx.music.R
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.Future

/** MediaProjection is held for the visible session. AudioRecord exists only after a tap. */
class PlaybackRecognitionService : Service() {
    companion object {
        private const val CHANNEL = "music_playback_recognition"
        private const val NOTICE = 47212
        private const val STOP = "stopPlaybackRecognition"
        private const val RATE = 16000
        private val rounds = intArrayOf(3, 6, 10)
        internal var active: PlaybackRecognitionService? = null
            private set
    }

    private val main = Handler(Looper.getMainLooper())
    private val deadline = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private var pendingRead: Future<*>? = null
    private var projection: MediaProjection? = null
    private var bridge: PlaybackRecognitionModule? = null
    private var bubble: RecognitionBubble? = null
    private var job: String? = null
    private val afp by lazy { PlaybackAfp(applicationContext) }
    private var songs = emptyList<BubbleSong>()
    private var closed = false
    private val callback = object : MediaProjection.Callback() {
        override fun onStop() = shutdown()
    }

    override fun onBind(intent: Intent?) = null

    private fun notification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "悬浮识曲", NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, NOTICE,
            Intent(this, PlaybackRecognitionService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.widget_ic_note)
            .setContentTitle("悬浮识曲已开启")
            .setContentText("点浮窗分段识别系统声音，关闭即结束授权")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(Notification.Action.Builder(null, "关闭悬浮识曲", stop).build())
            .build()
    }

    @Suppress("DEPRECATION")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP || closed) {
            shutdown()
            return START_NOT_STICKY
        }
        if (active != null) return START_NOT_STICKY
        val owner = PlaybackRecognitionModule.owner
        bridge = owner
        try {
            checkNotNull(owner)
            val grant = checkNotNull(intent?.getParcelableExtra<Intent>("grant"))
            check(Settings.canDrawOverlays(this))
            startForeground(NOTICE, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
            val manager = getSystemService(MediaProjectionManager::class.java)
            val session = checkNotNull(manager.getMediaProjection(Activity.RESULT_OK, grant))
            projection = session
            session.registerCallback(callback, main)
            bubble = RecognitionBubble(this, ::toggle, ::search, ::shutdown)
            bubble?.show()
            active = this
            owner.complete()
        } catch (_: Exception) {
            owner?.complete("无法显示识曲浮窗，请检查悬浮窗和系统音频授权")
            shutdown()
        }
        return START_NOT_STICKY
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        bubble?.reposition()
    }

    private fun search(keyword: String) {
        if (closed || keyword.isBlank()) return
        try {
            startActivity(Intent(this, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
            bridge?.emit("PlaybackRecognitionSearch", keyword)
            cancelJob()
            songs = emptyList()
            bubble?.idle()
        } catch (_: Exception) {
            Toast.makeText(this, "请回到听歌识曲查看结果", Toast.LENGTH_SHORT).show()
        }
    }

    private fun toggle() {
        if (closed) return
        if (job != null) {
            cancelJob()
            bubble?.idle()
            return
        }
        val session = projection ?: return
        val id = UUID.randomUUID().toString()
        job = id
        songs = emptyList()
        bubble?.progress("正在听 · 3 秒后匹配")
        deadline.postDelayed({
            if (job == id) {
                finish(id, "采集超时", "点按重试")
            }
        }, (rounds.last() + 5) * 1000L)
        pendingRead = worker.submit {
            try {
                capture(session, id)
            } catch (_: InterruptedException) {
                // Cancelled by the user or by the system.
            } catch (_: SecurityException) {
                main.post { if (job == id) shutdown() }
            } catch (_: Exception) {
                main.post { finish(id, "无法采集系统声音", "请检查播放状态或系统授权") }
            }
        }
    }

    private fun submitRound(id: String, pcm: String, round: Int) {
        if (job != id || closed) return
        val last = round == rounds.lastIndex
        if (last) {
            deadline.removeCallbacksAndMessages(null)
            deadline.postDelayed({
                if (job == id) {
                    finish(id, "识别超时", "点按重试")
                }
            }, 25000)
        }
        if (songs.isEmpty()) bubble?.progress("正在匹配 · 第 ${round + 1} 轮")
        try {
            checkNotNull(bridge).identify(id, pcm, round, last)
        } catch (_: Exception) {
            finish(id, "识别服务不可用", "请重新开启浮窗")
        }
    }

    private fun capture(session: MediaProjection, id: String) {
        val playback = AudioPlaybackCaptureConfiguration.Builder(session)
            .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
            .addMatchingUsage(AudioAttributes.USAGE_GAME)
            .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
            .excludeUid(Process.myUid())
            .build()
        val format = AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO).setSampleRate(RATE).build()
        val minimum = AudioRecord.getMinBufferSize(RATE, format.channelMask, format.encoding)
        check(minimum > 0)
        val record = AudioRecord.Builder().setAudioFormat(format)
            .setBufferSizeInBytes(maxOf(minimum * 2, RATE))
            .setAudioPlaybackCaptureConfig(playback).build()
        try {
            check(record.state == AudioRecord.STATE_INITIALIZED)
            record.startRecording()
            check(record.recordingState == AudioRecord.RECORDSTATE_RECORDING)
            val pcm = ByteArray(rounds.last() * RATE * 2)
            var total = 0
            for ((round, second) in rounds.withIndex()) {
                val target = second * RATE * 2
                while (total < target) {
                    if (Thread.currentThread().isInterrupted) throw InterruptedException()
                    val count = record.read(pcm, total, target - total, AudioRecord.READ_NON_BLOCKING)
                    check(count >= 0)
                    if (count == 0) Thread.sleep(20)
                    total += count
                }
                val snapshot = Base64.encodeToString(pcm, 0, total, Base64.NO_WRAP)
                main.post { submitRound(id, snapshot, round) }
            }
        } finally {
            try {
                if (record.recordingState == AudioRecord.RECORDSTATE_RECORDING) record.stop()
            } finally {
                record.release()
            }
        }
    }

    internal fun fingerprint(id: String, pcm: String, promise: Promise) {
        if (job != id || closed) promise.reject("AFP", "识曲已结束")
        else afp.compute(pcm, promise)
    }

    internal fun results(id: String, rows: List<BubbleSong>, done: Boolean, confirmed: Boolean) {
        if (job != id || closed) return
        songs = rows
        if (done) cancelJob()
        bubble?.results(rows, done, confirmed)
    }

    internal fun finish(id: String, title: String, detail: String) {
        if (job != id || closed) return
        cancelJob()
        if (songs.isNotEmpty()) bubble?.results(songs, true, false)
        else bubble?.message(title, detail)
    }

    private fun cancelJob() {
        val id = job ?: return
        deadline.removeCallbacksAndMessages(null)
        job = null
        pendingRead?.cancel(true)
        pendingRead = null
        afp.cancel()
        bridge?.emit("PlaybackRecognitionCancel", id)
    }

    internal fun shutdown() {
        if (closed) return
        closed = true
        cancelJob()
        afp.close()
        worker.shutdownNow()
        bubble?.dismiss()
        bubble = null
        projection?.let {
            it.unregisterCallback(callback)
            runCatching { it.stop() }
        }
        projection = null
        if (active === this) active = null
        bridge?.stopped()
        bridge = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        shutdown()
        super.onDestroy()
    }
}
