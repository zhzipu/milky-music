package com.lxnx.music.recorder

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.annotation.Keep
import com.facebook.react.bridge.Promise
import org.json.JSONObject

/** The microphone panel's WebView is unmounted while the user listens in another app. */
internal class PlaybackAfp(private val context: Context) {
    private val main = Handler(Looper.getMainLooper())
    private var view: WebView? = null
    private var ready = false
    private var seq = 0
    private val pending = mutableMapOf<String, Promise>()
    private val waiting = mutableMapOf<String, String>()

    @Keep
    private inner class Receiver {
        @JavascriptInterface
        fun postMessage(raw: String) {
            main.post {
                if (receiver !== this) return@post
                val msg = runCatching { JSONObject(raw) }.getOrNull() ?: return@post
                when (msg.optString("type")) {
                    "ready" -> {
                        if (!msg.optBoolean("ok")) return@post close()
                        ready = true
                        waiting.keys.toList().forEach(::dispatch)
                    }
                    "fp" -> {
                        val promise = pending.remove(msg.optString("id")) ?: return@post
                        if (msg.optBoolean("ok")) promise.resolve(msg.optString("fp"))
                        else promise.reject("AFP", "网易云指纹计算失败")
                    }
                }
            }
        }
    }
    private var receiver: Receiver? = null

    @SuppressLint("SetJavaScriptEnabled")
    private fun start() {
        val page = WebView(context)
        view = page
        page.settings.apply {
            javaScriptEnabled = true
            blockNetworkLoads = true
            allowContentAccess = false
            allowFileAccess = false
        }
        page.webViewClient = object : WebViewClient() {
            override fun onRenderProcessGone(webView: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (view === webView) close()
                return true
            }
        }
        val channel = Receiver()
        receiver = channel
        page.addJavascriptInterface(channel, "ReactNativeWebView")
        page.loadUrl("file:///android_asset/afp/index.html")
    }

    fun compute(pcm: String, promise: Promise) {
        val id = (++seq).toString()
        pending[id] = promise
        waiting[id] = JSONObject().put("type", "fp").put("id", id).put("pcm", pcm).toString()
        main.postDelayed({ if (pending.containsKey(id)) close() }, 5000L)
        try {
            if (view == null) start()
            if (ready) dispatch(id)
        } catch (_: Exception) {
            close()
        }
    }

    private fun dispatch(id: String) {
        val body = waiting.remove(id) ?: return
        view?.evaluateJavascript("document.dispatchEvent(new MessageEvent('message',{data:${JSONObject.quote(body)}}))", null)
    }

    fun cancel() {
        waiting.clear()
        pending.values.forEach { it.reject("AFP", "识曲已结束") }
        pending.clear()
    }

    fun close() {
        cancel()
        ready = false
        receiver = null
        view?.destroy()
        view = null
    }
}
