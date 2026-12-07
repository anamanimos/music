package com.sevencols.music

import android.Manifest
import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.PowerManager
import android.provider.Settings
import android.view.ViewGroup
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private var playbackService: PlaybackService? = null
    private var serviceBound = false
    private var attachedWebView: WebView? = null
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null

    private val filePickerLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val cb = pendingFileCallback
            pendingFileCallback = null
            if (cb != null) {
                val uris = WebChromeClient.FileChooserParams.parseResult(
                    result.resultCode,
                    result.data
                )
                cb.onReceiveValue(uris)
            }
        }

    private val notifPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ ->
            promptBatteryOptimizationIfNeeded()
        }

    private val serviceConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, binder: IBinder?) {
            val svc = (binder as? PlaybackService.LocalBinder)?.getService() ?: return
            playbackService = svc
            serviceBound = true
            svc.activityFileChooserHandler = { intent, cb ->
                pendingFileCallback = cb
                try {
                    filePickerLauncher.launch(intent)
                    true
                } catch (_: Throwable) {
                    pendingFileCallback = null
                    false
                }
            }
            attachSharedWebView(svc)
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            playbackService?.activityFileChooserHandler = null
            playbackService = null
            serviceBound = false
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        rootContainer = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(ContextCompat.getColor(this@MainActivity, R.color.studio_bg))
        }
        setContentView(rootContainer)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = attachedWebView
                if (wv != null && wv.canGoBack()) {
                    wv.goBack()
                } else {
                    moveTaskToBack(true)
                }
            }
        })

        val svcIntent = Intent(this, PlaybackService::class.java)
        ContextCompat.startForegroundService(this, svcIntent)
        bindService(svcIntent, serviceConnection, Context.BIND_AUTO_CREATE)

        requestRuntimePermissionsIfNeeded()
    }

    override fun onResume() {
        super.onResume()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && isXiaomiDevice()) {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            if (pm.isIgnoringBatteryOptimizations(packageName)) {
                promptMiuiBatteryGuideIfNeeded()
            }
        }
    }

    private fun attachSharedWebView(svc: PlaybackService) {
        val wv = svc.getOrCreateWebView(this)
        if (wv.parent !== rootContainer) {
            (wv.parent as? ViewGroup)?.removeView(wv)
            rootContainer.removeAllViews()
            rootContainer.addView(
                wv,
                ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
        }
        attachedWebView = wv
    }

    private fun requestRuntimePermissionsIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                return
            }
        }
        promptBatteryOptimizationIfNeeded()
    }

    private fun isXiaomiDevice(): Boolean {
        val manuf = (Build.MANUFACTURER ?: "").lowercase()
        val brand = (Build.BRAND ?: "").lowercase()
        return manuf.contains("xiaomi") ||
            manuf.contains("redmi") ||
            manuf.contains("poco") ||
            brand.contains("xiaomi") ||
            brand.contains("redmi") ||
            brand.contains("poco")
    }

    private fun openMiuiBatterySettings() {
        val candidates = listOf(
            Intent().apply {
                setClassName(
                    "com.miui.powerkeeper",
                    "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"
                )
                putExtra("package_name", packageName)
                putExtra("package_label", "Sevencols Music")
            },
            Intent().apply {
                setClassName(
                    "com.miui.securitycenter",
                    "com.miui.permcenter.autostart.AutoStartManagementActivity"
                )
            },
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:$packageName")
            }
        )
        for (intent in candidates) {
            try {
                startActivity(intent)
                return
            } catch (_: Throwable) {
            }
        }
    }

    @SuppressLint("BatteryLife")
    private fun promptBatteryOptimizationIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        val prefs = getSharedPreferences("sevencols_prefs", Context.MODE_PRIVATE)

        if (!pm.isIgnoringBatteryOptimizations(packageName) &&
            !prefs.getBoolean("battery_prompt_shown", false)
        ) {
            prefs.edit().putBoolean("battery_prompt_shown", true).apply()
            AlertDialog.Builder(this)
                .setTitle("Putar Musik Tanpa Henti")
                .setMessage(
                    "Izinkan Sevencols Music berjalan tanpa batasan baterai agar musik & pengumuman suara tidak berhenti saat layar mati."
                )
                .setPositiveButton("Izinkan") { _, _ ->
                    try {
                        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                    } catch (_: Throwable) {
                    }
                }
                .setNegativeButton("Nanti") { _, _ ->
                    if (isXiaomiDevice()) {
                        promptMiuiBatteryGuideIfNeeded()
                    }
                }
                .show()
            return
        }

        if (isXiaomiDevice()) {
            promptMiuiBatteryGuideIfNeeded()
        }
    }

    private fun promptMiuiBatteryGuideIfNeeded() {
        val prefs = getSharedPreferences("sevencols_prefs", Context.MODE_PRIVATE)
        if (prefs.getBoolean("miui_battery_guide_v3", false)) return
        prefs.edit().putBoolean("miui_battery_guide_v3", true).apply()

        AlertDialog.Builder(this)
            .setTitle("Pengaturan Baterai HP Xiaomi / Redmi")
            .setMessage(
                "Agar lagu & pemutar tidak dimatikan MIUI di latar belakang:\n\n" +
                    "1. Penghemat baterai → pilih 'Tidak ada pembatasan'\n" +
                    "2. Aktifkan 'Mulai otomatis' (Autostart)\n" +
                    "3. Kunci (ikon gembok) aplikasi di Recent Apps"
            )
            .setPositiveButton("Buka Pengaturan") { _, _ ->
                openMiuiBatterySettings()
            }
            .setNegativeButton("Sudah Diatur", null)
            .show()
    }

    override fun onDestroy() {
        playbackService?.activityFileChooserHandler = null
        playbackService?.detachWebViewContext()
        attachedWebView?.let { wv ->
            if (wv.parent === rootContainer) {
                rootContainer.removeView(wv)
            }
        }
        attachedWebView = null
        if (serviceBound) {
            unbindService(serviceConnection)
            serviceBound = false
        }
        super.onDestroy()
    }
}
