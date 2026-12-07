package com.sevencols.music

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.MutableContextWrapper
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Binder
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.media.app.NotificationCompat.MediaStyle
import androidx.media.session.MediaButtonReceiver
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class PlaybackService : Service() {

    companion object {
        const val START_URL = "https://music.sevencols.com/"
        private const val CHANNEL_ID = "sevencols_playback_channel"
        private const val NOTIF_ID = 7001
        private const val ACTION_PREV = "com.sevencols.music.ACTION_PREV"
        private const val ACTION_REW10 = "com.sevencols.music.ACTION_REW10"
        private const val ACTION_TOGGLE = "com.sevencols.music.ACTION_TOGGLE"
        private const val ACTION_FWD10 = "com.sevencols.music.ACTION_FWD10"
        private const val ACTION_NEXT = "com.sevencols.music.ACTION_NEXT"
        private const val ACTION_STOP = "com.sevencols.music.ACTION_STOP"
    }

    inner class LocalBinder : Binder() {
        fun getService(): PlaybackService = this@PlaybackService
    }

    private val binder = LocalBinder()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val artExecutor = Executors.newSingleThreadExecutor()

    private lateinit var mediaSession: MediaSessionCompat
    private lateinit var notificationManager: NotificationManager
    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var keepAliveTrack: AudioTrack? = null
    private var keepAliveActive = false

    private val stopKeepAliveRunnable = Runnable {
        stopSilentKeepaliveImmediate()
    }

    private val webViewKeepAliveRunnable = object : Runnable {
        override fun run() {
            if (!currentPlaying && !keepAliveActive) return
            try {
                webView?.resumeTimers()
                webView?.onResume()
                acquireWakeLocks()
                syncMediaSessionMetadataAndState()
            } catch (_: Throwable) {
            }
            mainHandler.postDelayed(this, 20_000L)
        }
    }

    private var webViewContext: MutableContextWrapper? = null
    private var webView: WebView? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    var activityFileChooserHandler: ((Intent, ValueCallback<Array<Uri>>) -> Boolean)? = null

    private var currentTitle = "Sevencols Music"
    private var currentArtist = "Ready to stream"
    private var currentCoverUrl = ""
    private var currentArtwork: Bitmap? = null
    private var defaultArtwork: Bitmap? = null
    private var currentAccentColor: Int = Color.parseColor("#5C2300")
    private val artworkCache = object : LinkedHashMap<String, Bitmap>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Bitmap>?): Boolean = size > 12
    }
    private var currentPlaying = false
    private var currentPositionMs = 0L
    private var currentDurationMs = 0L

    override fun onCreate() {
        super.onCreate()
        notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        defaultArtwork = try {
            BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher)
        } catch (_: Throwable) {
            null
        }
        createNotificationChannel()
        initWakeLocks()
        initMediaSession()
        startForegroundSafely(buildNotification())
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_PREV -> dispatchWebAction("prev", null)
            ACTION_REW10 -> dispatchWebAction("seek_delta", -10.0)
            ACTION_TOGGLE -> dispatchWebAction("toggle_play", null)
            ACTION_FWD10 -> dispatchWebAction("seek_delta", 10.0)
            ACTION_NEXT -> dispatchWebAction("next", null)
            ACTION_STOP -> {
                dispatchWebAction("pause", null)
                currentPlaying = false
                stopSilentKeepaliveImmediate()
                releaseWakeLocks()
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            else -> {
                MediaButtonReceiver.handleIntent(mediaSession, intent)
                startForegroundSafely(buildNotification())
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onTaskRemoved(rootIntent: Intent?) {
        if (!currentPlaying) {
            releaseWakeLocks()
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        stopSilentKeepaliveImmediate()
        artExecutor.shutdownNow()
        releaseWakeLocks()
        try {
            mediaSession.isActive = false
            mediaSession.release()
        } catch (_: Throwable) {
        }
        try {
            (webView?.parent as? ViewGroup)?.removeView(webView)
            webView?.destroy()
            webView = null
        } catch (_: Throwable) {
        }
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun getOrCreateWebView(hostContext: Context): WebView {
        if (webView != null) {
            webViewContext?.baseContext = hostContext
            webView?.resumeTimers()
            return webView!!
        }

        val wrapper = MutableContextWrapper(hostContext)
        webViewContext = wrapper

        val wv = WebView(wrapper).apply {
            setBackgroundColor(Color.parseColor("#0A0A0A"))
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = true
                allowContentAccess = true
                useWideViewPort = true
                loadWithOverviewMode = true
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                cacheMode = WebSettings.LOAD_DEFAULT
                if (!userAgentString.contains("SevencolsMusicAPK")) {
                    val info = getHardwareDeviceInfo()
                    userAgentString = "$userAgentString SevencolsMusicAPK/1.0 (${info.platform}; ${info.displayModel})"
                }
            }

            val targetWebView = this
            CookieManager.getInstance().apply {
                setAcceptCookie(true)
                setAcceptThirdPartyCookies(targetWebView, true)
            }

            addJavascriptInterface(NativeBridge(), "SevencolsNative")

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    val scheme = uri.scheme?.lowercase() ?: return false
                    if (scheme == "http" || scheme == "https") {
                        return false
                    }
                    return try {
                        val external = Intent(Intent.ACTION_VIEW, uri).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        applicationContext.startActivity(external)
                        true
                    } catch (_: Throwable) {
                        false
                    }
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    CookieManager.getInstance().flush()
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    if (filePathCallback == null || fileChooserParams == null) return false
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback
                    val handler = activityFileChooserHandler
                    return if (handler != null) {
                        val intent = fileChooserParams.createIntent()
                        if (!handler(intent, filePathCallback)) {
                            fileChooserCallback = null
                            false
                        } else {
                            true
                        }
                    } else {
                        fileChooserCallback = null
                        false
                    }
                }
            }
        }

        wv.loadUrl(START_URL)
        webView = wv
        return wv
    }

    fun detachWebViewContext() {
        webViewContext?.baseContext = applicationContext
    }

    private fun initWakeLocks() {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "SevencolsMusic::AudioWakeLock"
        ).apply {
            setReferenceCounted(false)
        }
        val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        @Suppress("DEPRECATION")
        val lockMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            WifiManager.WIFI_MODE_FULL_LOW_LATENCY
        } else {
            WifiManager.WIFI_MODE_FULL_HIGH_PERF
        }
        wifiLock = wm.createWifiLock(lockMode, "SevencolsMusic::WifiLock").apply {
            setReferenceCounted(false)
        }
        acquireWakeLocks()
    }

    private fun acquireWakeLocks() {
        try {
            if (wakeLock?.isHeld == false) {
                wakeLock?.acquire(12 * 60 * 60 * 1000L)
            }
            if (wifiLock?.isHeld == false) {
                wifiLock?.acquire()
            }
        } catch (_: Throwable) {
        }
    }

    private fun releaseWakeLocks() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
            if (wifiLock?.isHeld == true) wifiLock?.release()
        } catch (_: Throwable) {
        }
    }

    private fun startSilentKeepalive() {
        mainHandler.removeCallbacks(stopKeepAliveRunnable)
        if (keepAliveActive && keepAliveTrack != null) return
        try {
            val sampleRate = 8000
            val minBuf = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            ).coerceAtLeast(sampleRate * 2)
            val bufBytes = if (minBuf % 2 == 0) minBuf else minBuf + 1
            val frames = bufBytes / 2
            val silence = ShortArray(frames)
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
            val format = AudioFormat.Builder()
                .setSampleRate(sampleRate)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build()
            val track = AudioTrack(
                attrs,
                format,
                bufBytes,
                AudioTrack.MODE_STATIC,
                AudioManager.AUDIO_SESSION_ID_GENERATE
            )
            track.write(silence, 0, silence.size)
            track.setLoopPoints(0, frames, -1)
            track.setVolume(0f)
            track.play()
            keepAliveTrack = track
            keepAliveActive = true
        } catch (_: Throwable) {
            keepAliveTrack = null
            keepAliveActive = false
        }
    }

    private fun scheduleStopSilentKeepalive() {
        mainHandler.removeCallbacks(stopKeepAliveRunnable)
        mainHandler.postDelayed(stopKeepAliveRunnable, 4500L)
    }

    private fun stopSilentKeepaliveImmediate() {
        mainHandler.removeCallbacks(stopKeepAliveRunnable)
        keepAliveActive = false
        try {
            keepAliveTrack?.pause()
            keepAliveTrack?.flush()
            keepAliveTrack?.release()
        } catch (_: Throwable) {
        }
        keepAliveTrack = null
    }

    private fun initMediaSession() {
        val pendingActivity = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        mediaSession = MediaSessionCompat(this, "SevencolsMusicSession").apply {
            setSessionActivity(pendingActivity)
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() {
                    dispatchWebAction("play", null)
                }

                override fun onPause() {
                    dispatchWebAction("pause", null)
                }

                override fun onSkipToNext() {
                    dispatchWebAction("next", null)
                }

                override fun onSkipToPrevious() {
                    dispatchWebAction("prev", null)
                }

                override fun onRewind() {
                    dispatchWebAction("seek_delta", -10.0)
                }

                override fun onFastForward() {
                    dispatchWebAction("seek_delta", 10.0)
                }

                override fun onSeekTo(pos: Long) {
                    val sec = pos.toDouble() / 1000.0
                    dispatchWebAction("seek", sec)
                }

                override fun onStop() {
                    dispatchWebAction("pause", null)
                }
            })
            isActive = true
        }
        syncMediaSessionMetadataAndState()
    }

    private fun dispatchWebAction(action: String, value: Double?) {
        mainHandler.post {
            val wv = webView ?: return@post
            wv.onResume()
            wv.resumeTimers()
            val arg = value?.toString() ?: "null"
            val js = "window.__sevencolsNativeAction && window.__sevencolsNativeAction('$action', $arg);"
            wv.evaluateJavascript(js, null)
        }
    }

    private data class HardwareDeviceInfo(
        val brand: String,
        val model: String,
        val displayModel: String,
        val platform: String,
        val nativeDeviceId: String
    )

    @SuppressLint("HardwareIds")
    private fun getHardwareDeviceInfo(): HardwareDeviceInfo {
        val rawManuf = (Build.MANUFACTURER ?: "").trim()
        val rawModel = (Build.MODEL ?: "").trim()
        val brand = rawManuf.replaceFirstChar {
            if (it.isLowerCase()) it.titlecase() else it.toString()
        }
        val displayModel = when {
            rawModel.isBlank() -> brand.ifBlank { "Android Device" }
            brand.isBlank() -> rawModel
            rawModel.startsWith(brand, ignoreCase = true) -> rawModel
            else -> "$brand $rawModel"
        }
        val platform = "Android ${Build.VERSION.RELEASE ?: ""}".trim()
        val androidId = try {
            Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID) ?: ""
        } catch (_: Throwable) {
            ""
        }
        val nativeDeviceId = if (androidId.isNotBlank()) "apk-$androidId" else ""
        return HardwareDeviceInfo(
            brand = brand,
            model = rawModel,
            displayModel = displayModel,
            platform = platform,
            nativeDeviceId = nativeDeviceId
        )
    }

    inner class NativeBridge {
        @JavascriptInterface
        fun getDeviceInfo(): String {
            val info = getHardwareDeviceInfo()
            return JSONObject().apply {
                put("brand", info.brand)
                put("model", info.model)
                put("displayModel", info.displayModel)
                put("platform", info.platform)
                put("clientType", "apk")
                put("nativeDeviceId", info.nativeDeviceId)
                put("isMobile", true)
            }.toString()
        }

        @JavascriptInterface
        fun updatePlaybackState(jsonStr: String) {
            mainHandler.post {
                try {
                    val obj = JSONObject(jsonStr)
                    val title = obj.optString("title", "").ifBlank { "Sevencols Music" }
                    val artist = obj.optString("artist", "").ifBlank { "Sevencols Studio" }
                    val coverUrl = obj.optString("coverUrl", "")
                    val playing = obj.optBoolean("playing", false)
                    val posSec = obj.optDouble("position", 0.0)
                    val durSec = obj.optDouble("duration", 0.0)

                    currentTitle = title
                    currentArtist = artist
                    currentPlaying = playing
                    currentPositionMs = (posSec.coerceAtLeast(0.0) * 1000.0).toLong()
                    currentDurationMs = (durSec.coerceAtLeast(0.0) * 1000.0).toLong()

                    acquireWakeLocks()
                    if (playing) {
                        startSilentKeepalive()
                        mainHandler.removeCallbacks(webViewKeepAliveRunnable)
                        mainHandler.postDelayed(webViewKeepAliveRunnable, 20_000L)
                    } else {
                        scheduleStopSilentKeepalive()
                    }

                    if (coverUrl.isNotBlank() && coverUrl != currentCoverUrl) {
                        currentCoverUrl = coverUrl
                        val cached = synchronized(artworkCache) { artworkCache[coverUrl] }
                        if (cached != null) {
                            currentArtwork = cached
                            currentAccentColor = extractRichDarkColor(cached)
                        } else {
                            fetchArtworkAsync(coverUrl)
                        }
                    } else if (coverUrl.isBlank()) {
                        currentCoverUrl = ""
                        currentArtwork = null
                        currentAccentColor = Color.parseColor("#5C2300")
                    }

                    syncMediaSessionMetadataAndState()
                    val notif = buildNotification()
                    if (playing) {
                        startForegroundSafely(notif)
                    } else {
                        notificationManager.notify(NOTIF_ID, notif)
                    }
                } catch (_: Throwable) {
                }
            }
        }
    }

    private fun extractRichDarkColor(bitmap: Bitmap): Int {
        return try {
            val scaled = Bitmap.createScaledBitmap(bitmap, 12, 12, true)
            var rSum = 0L
            var gSum = 0L
            var bSum = 0L
            var count = 0L
            for (y in 2 until 10) {
                for (x in 2 until 10) {
                    val px = scaled.getPixel(x, y)
                    rSum += Color.red(px)
                    gSum += Color.green(px)
                    bSum += Color.blue(px)
                    count++
                }
            }
            if (scaled !== bitmap) scaled.recycle()
            if (count == 0L) return Color.parseColor("#5C2300")
            val r = ((rSum / count) * 0.45).toInt().coerceIn(20, 120)
            val g = ((gSum / count) * 0.45).toInt().coerceIn(14, 96)
            val b = ((bSum / count) * 0.45).toInt().coerceIn(14, 110)
            Color.rgb(r, g, b)
        } catch (_: Throwable) {
            Color.parseColor("#5C2300")
        }
    }

    private fun fetchArtworkAsync(urlStr: String) {
        artExecutor.execute {
            try {
                val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 6000
                    readTimeout = 6000
                    instanceFollowRedirects = true
                    setRequestProperty("Accept", "image/*")
                    val cookies = CookieManager.getInstance().getCookie(urlStr)
                    if (!cookies.isNullOrBlank()) {
                        setRequestProperty("Cookie", cookies)
                    }
                }
                if (conn.responseCode in 200..299) {
                    conn.inputStream.use { stream ->
                        val bmp = BitmapFactory.decodeStream(stream)
                        if (bmp != null) {
                            synchronized(artworkCache) {
                                artworkCache[urlStr] = bmp
                            }
                            val accent = extractRichDarkColor(bmp)
                            mainHandler.post {
                                if (currentCoverUrl == urlStr) {
                                    currentArtwork = bmp
                                    currentAccentColor = accent
                                    syncMediaSessionMetadataAndState()
                                    notificationManager.notify(NOTIF_ID, buildNotification())
                                }
                            }
                        }
                    }
                }
                conn.disconnect()
            } catch (_: Throwable) {
            }
        }
    }

    private fun syncMediaSessionMetadataAndState() {
        val artwork = currentArtwork ?: defaultArtwork
        val metadataBuilder = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "Sevencols Music")
        if (currentDurationMs > 0L) {
            metadataBuilder.putLong(MediaMetadataCompat.METADATA_KEY_DURATION, currentDurationMs)
        }
        if (currentCoverUrl.isNotBlank()) {
            metadataBuilder.putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, currentCoverUrl)
        }
        artwork?.let {
            metadataBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, it)
            metadataBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ART, it)
            metadataBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON, it)
        }
        mediaSession.setMetadata(metadataBuilder.build())

        val stateCode = if (currentPlaying) {
            PlaybackStateCompat.STATE_PLAYING
        } else {
            PlaybackStateCompat.STATE_PAUSED
        }
        val speed = if (currentPlaying) 1.0f else 0.0f
        val actions = PlaybackStateCompat.ACTION_PLAY or
            PlaybackStateCompat.ACTION_PAUSE or
            PlaybackStateCompat.ACTION_PLAY_PAUSE or
            PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
            PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or
            PlaybackStateCompat.ACTION_REWIND or
            PlaybackStateCompat.ACTION_FAST_FORWARD or
            PlaybackStateCompat.ACTION_SEEK_TO or
            PlaybackStateCompat.ACTION_STOP

        val playbackState = PlaybackStateCompat.Builder()
            .setActions(actions)
            .setState(stateCode, currentPositionMs, speed, SystemClock.elapsedRealtime())
            .build()
        mediaSession.setPlaybackState(playbackState)
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val prevPending = PendingIntent.getService(
            this,
            1,
            Intent(this, PlaybackService::class.java).setAction(ACTION_PREV),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val rewPending = PendingIntent.getService(
            this,
            2,
            Intent(this, PlaybackService::class.java).setAction(ACTION_REW10),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val togglePending = PendingIntent.getService(
            this,
            3,
            Intent(this, PlaybackService::class.java).setAction(ACTION_TOGGLE),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val fwdPending = PendingIntent.getService(
            this,
            4,
            Intent(this, PlaybackService::class.java).setAction(ACTION_FWD10),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val nextPending = PendingIntent.getService(
            this,
            5,
            Intent(this, PlaybackService::class.java).setAction(ACTION_NEXT),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val playPauseIcon = if (currentPlaying) {
            R.drawable.ic_media_pause
        } else {
            R.drawable.ic_media_play
        }
        val playPauseLabel = if (currentPlaying) "Pause" else "Play"
        val artwork = currentArtwork ?: defaultArtwork

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_music_notif)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist)
            .setSubText("Sevencols Studio")
            .setLargeIcon(artwork)
            .setColor(currentAccentColor)
            .setColorized(true)
            .setContentIntent(openIntent)
            .setOngoing(currentPlaying || keepAliveActive)
            .setOnlyAlertOnce(true)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(R.drawable.ic_media_prev, "Previous", prevPending)
            .addAction(R.drawable.ic_media_rew10, "Rewind 10s", rewPending)
            .addAction(playPauseIcon, playPauseLabel, togglePending)
            .addAction(R.drawable.ic_media_fwd10, "Forward 10s", fwdPending)
            .addAction(R.drawable.ic_media_next, "Next", nextPending)
            .setStyle(
                MediaStyle()
                    .setMediaSession(mediaSession.sessionToken)
                    .setShowActionsInCompactView(0, 2, 4)
            )
            .build()
    }

    private fun startForegroundSafely(notification: Notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceCompat.startForeground(
                this,
                NOTIF_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            )
        } else {
            startForeground(NOTIF_ID, notification)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Sevencols Music Playback",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps music & announcements playing when screen is locked"
                setShowBadge(false)
            }
            notificationManager.createNotificationChannel(channel)
        }
    }
}
