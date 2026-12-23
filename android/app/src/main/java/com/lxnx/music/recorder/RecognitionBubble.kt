package com.lxnx.music.recorder

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.drawable.RippleDrawable
import android.widget.ScrollView
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.text.Layout
import android.text.TextUtils
import android.view.*
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs
import kotlin.math.roundToInt

internal data class BubbleSong(val title: String, val artist: String, val sources: String, val keyword: String)

/** One touchable window, sized to its content so touches outside go to the playing app. */
internal class RecognitionBubble(
    private val context: Context,
    private val listen: () -> Unit,
    private val open: (String) -> Unit,
    private val close: () -> Unit
) {
    private val manager = context.getSystemService(WindowManager::class.java)
    private val slop = ViewConfiguration.get(context).scaledTouchSlop
    private val mint = Color.rgb(123, 237, 195)
    private fun dp(value: Int) = (context.resources.displayMetrics.density * value).roundToInt()
    private val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.RIGHT
        x = dp(12)
        y = dp(166)
        title = "悬浮识曲"
    }

    private val container = object : LinearLayout(context) {
        private var downX = 0f
        private var downY = 0f
        private var startX = 0
        private var startY = 0
        private var dragging = false
        private var fromHeader = false

        override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    fromHeader = event.y <= header.bottom
                    downX = event.rawX
                    downY = event.rawY
                    startX = params.x
                    startY = params.y
                    dragging = false
                }
                MotionEvent.ACTION_MOVE -> {
                    if (!fromHeader) return false
                    if (abs(event.rawX - downX) > slop || abs(event.rawY - downY) > slop) dragging = true
                }
            }
            return dragging
        }

        override fun onTouchEvent(event: MotionEvent): Boolean {
            if (!dragging) return super.onTouchEvent(event)
            if (event.actionMasked == MotionEvent.ACTION_MOVE || event.actionMasked == MotionEvent.ACTION_UP) {
                params.x = startX - (event.rawX - downX).roundToInt()
                params.y = startY + (event.rawY - downY).roundToInt()
                reposition()
            }
            return true
        }
    }

    private var busy = false
    private val waveform = object : View(context) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun onDraw(canvas: Canvas) {
            val cx = width / 2f
            val cy = height / 2f
            paint.color = if (busy) Color.WHITE else mint
            canvas.drawCircle(cx, cy, dp(19).toFloat(), paint)
            paint.color = Color.rgb(23, 26, 30)
            if (busy) {
                val r = dp(6).toFloat()
                canvas.drawRoundRect(cx - r, cy - r, cx + r, cy + r, 3f, 3f, paint)
            } else {
                paint.strokeCap = Paint.Cap.ROUND
                paint.strokeWidth = dp(2).toFloat()
                intArrayOf(3, 7, 10, 5, 3).forEachIndexed { i, height ->
                    val x = cx + dp((i - 2) * 4)
                    canvas.drawLine(x, cy - dp(height), x, cy + dp(height), paint)
                }
            }
        }
    }
    private val heading = TextView(context).apply {
        textSize = 14f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(Color.WHITE)
        setSingleLine()
        ellipsize = TextUtils.TruncateAt.END
    }
    private val caption = TextView(context).apply {
        textSize = 11f
        setTextColor(Color.rgb(197, 201, 210))
        setSingleLine()
        ellipsize = TextUtils.TruncateAt.END
    }
    private val label = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding(dp(10), dp(5), dp(10), dp(5))
        minimumHeight = dp(48)
        addView(heading)
        addView(caption)
        setOnClickListener {
            if (songs.isEmpty()) listen() else {
                expanded = !expanded
                updatePanel()
            }
        }
    }

    private val list = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(6), 0, dp(6), dp(6))
    }
    private val panel = ScrollView(context).apply {
        visibility = View.GONE
        isVerticalScrollBarEnabled = true
        addView(list, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
    }
    private val shell = GradientDrawable().apply {
        setColor(Color.rgb(30, 31, 37))
        cornerRadius = dp(30).toFloat()
        setStroke(1, 0x45FFFFFF)
    }
    private var songs = emptyList<BubbleSong>()
    private var expanded = false
    private var confirmed = false
    private val waveformWidth = dp(48)
    private val closeWidth = dp(44)
    private val header = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        waveform.setOnClickListener { listen() }
        addView(waveform, waveformWidth, dp(48))
        addView(label, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        addView(TextView(context).apply {
            text = "×"
            textSize = 23f
            setTextColor(Color.LTGRAY)
            gravity = Gravity.CENTER
            contentDescription = "关闭悬浮识曲"
            setOnClickListener { close() }
        }, closeWidth, dp(48))
    }

    init {
        container.apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(3), dp(3), dp(3), dp(3))
            elevation = dp(8).toFloat()
            background = shell
            addView(header, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            addView(panel, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            addOnLayoutChangeListener { _, l, t, r, b, ol, ot, or, ob ->
                if (r - l != or - ol || b - t != ob - ot) post { reposition() }
            }
        }
        idle()
    }

    private fun songLine(value: String, size: Float, color: Int) = TextView(context).apply {
        text = value
        textSize = size
        setTextColor(color)
        setSingleLine()
        ellipsize = TextUtils.TruncateAt.END
    }

    private fun songRow(song: BubbleSong, top: Boolean) = LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = dp(58)
        setPadding(dp(11), dp(7), dp(11), dp(7))
        val accent = if (top) mint else Color.rgb(201, 205, 213)
        val tile = GradientDrawable().apply {
            setColor(if (top) 0x207BEDC3 else 0x0EFFFFFF)
            cornerRadius = dp(14).toFloat()
        }
        background = RippleDrawable(ColorStateList.valueOf(0x25FFFFFF), tile, null)
        addView(LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            addView(songLine(song.title, 14f, Color.WHITE).apply {
                setTypeface(typeface, Typeface.BOLD)
            })
            // Keep the entire first line available for the title, even with three sources.
            addView(LinearLayout(context).apply {
                gravity = Gravity.CENTER_VERTICAL
                addView(songLine(song.artist.ifBlank { "未知歌手" }, 12f, Color.LTGRAY),
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                addView(songLine(song.sources, 11f, accent).apply {
                    maxWidth = dp(128)
                    if (song.sources.length > 13) textSize = 10f
                    setPadding(dp(6), 0, 0, 0)
                })
            }, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        addView(songLine("›", 20f, accent).apply { setPadding(dp(7), 0, 0, 0) })
        contentDescription = "搜索 ${song.title}，${song.artist}，${song.sources}"
        setOnClickListener { open(song.keyword) }
    }

    private fun updatePanel() {
        panel.visibility = if (expanded) View.VISIBLE else View.GONE
        shell.cornerRadius = dp(if (expanded) 22 else 30).toFloat()
        if (songs.isNotEmpty()) {
            val state = when {
                busy -> "正在核对"
                confirmed -> "已识别"
                else -> "可能的歌曲"
            }
            val title = if (expanded) "$state · ${songs.size} 首" else songs.first().title
            render(title, if (expanded) "点歌名搜索  ·  收起 ⌃" else "$state  ·  展开 ⌄", busy)
        }
    }

    fun results(rows: List<BubbleSong>, done: Boolean, verified: Boolean) {
        if (rows.isEmpty()) return
        val first = songs.isEmpty()
        val redraw = rows != songs || verified != confirmed
        songs = rows
        confirmed = verified
        busy = !done
        if (redraw) {
            list.removeAllViews()
            rows.forEachIndexed { index, song ->
                list.addView(songRow(song, verified && index == 0),
                    LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(4) })
            }
        }
        if (first) {
            expanded = true
            panel.scrollTo(0, 0)
        }
        updatePanel()
        if (first) {
            panel.alpha = 0f
            panel.translationY = -dp(10).toFloat()
            panel.animate().alpha(1f).translationY(0f).setDuration(190).start()
        }
    }

    private fun resetPanel() {
        if (songs.isEmpty()) return
        songs = emptyList()
        expanded = false
        confirmed = false
        list.removeAllViews()
        updatePanel()
    }

    fun show() {
        resize()
        manager.addView(container, params)
        container.post { reposition() }
    }

    private fun resize() {
        val bounds = if (Build.VERSION.SDK_INT >= 30) manager.currentWindowMetrics.bounds
        else context.resources.displayMetrics.let { Rect(0, 0, it.widthPixels, it.heightPixels) }
        val maxWidth = minOf(dp(336), (bounds.width() - dp(16)).coerceAtLeast(1))
        // Measure the new strings independently of the previous window's measured width.
        // Otherwise Android can keep the compact idle width when only the text changes.
        val controls = container.paddingLeft + container.paddingRight + waveformWidth +
            closeWidth + label.paddingLeft + label.paddingRight
        val textWidth = maxOf(Layout.getDesiredWidth(heading.text, heading.paint),
            Layout.getDesiredWidth(caption.text, caption.paint)).roundToInt() + dp(4)
        val compactWidth = controls + textWidth
        params.width = when {
            expanded -> maxWidth
            busy && songs.isEmpty() -> maxOf(dp(252), compactWidth)
            else -> compactWidth
        }.coerceAtMost(maxWidth)
        if (expanded) {
            val height = minOf(dp(204), (bounds.height() - dp(130)).coerceAtLeast(dp(60)))
            val target = if (songs.size <= 2 && dp(70) * songs.size <= height)
                ViewGroup.LayoutParams.WRAP_CONTENT else height
            if (panel.layoutParams.height != target) panel.layoutParams = panel.layoutParams.apply { this.height = target }
        }
        params.x = params.x.coerceIn(0, (bounds.width() - params.width).coerceAtLeast(0))
        params.y = params.y.coerceIn(0, (bounds.height() - container.height - dp(48)).coerceAtLeast(0))
    }

    fun reposition() {
        if (!container.isAttachedToWindow) return
        resize()
        try { manager.updateViewLayout(container, params) } catch (_: Exception) { close() }
    }

    private fun render(title: String, detail: String, listening: Boolean) {
        busy = listening
        heading.text = title
        caption.text = detail
        caption.visibility = if (detail.isEmpty()) View.GONE else View.VISIBLE
        waveform.contentDescription = if (busy) "取消识别" else "识别系统声音"
        waveform.invalidate()
        reposition()
    }

    fun idle() = message("点按识曲", "")
    fun progress(status: String) {
        resetPanel()
        render(status, "点按取消", true)
    }
    fun message(title: String, detail: String) {
        resetPanel()
        render(title, detail, false)
    }
    fun dismiss() {
        runCatching { manager.removeViewImmediate(container) }
    }
}
