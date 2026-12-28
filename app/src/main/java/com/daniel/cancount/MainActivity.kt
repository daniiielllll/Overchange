package com.daniel.cancount

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.DocumentsContract
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.daniel.cancount.data.Repo
import org.json.JSONObject
import java.io.File
import kotlin.concurrent.thread

class MainActivity : ComponentActivity() {
  private val vm: MainViewModel by viewModels()
  private lateinit var web: WebView
  private lateinit var root: FrameLayout
  private var ready = false
  /** True when a shortcut or tile opened the app to do something; no permission dialog then. */
  private var busyWithShortcut = false
  private val askNotify = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}
  private val waiting = mutableListOf<String>()

  private val scanner = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
    val d = r.data
    if (r.resultCode == RESULT_OK && d != null) {
      val code = d.getStringExtra("code") ?: ""; val photo = d.getStringExtra("photo")
      val batch = d.getStringExtra("batch")
      if (batch != null) js("batchLogged", batch)
      else if ((code.startsWith("VOLTLOG1:") || code.startsWith("VOLTLOG2:") || code.startsWith("OCF2:"))) js("friend", code)
      else if (photo != null) read(File(photo), code, aspect = d.getFloatExtra("aspect", 0f))
      else js("scanned", "", "", "", code)
    }
  }
  private val gallery = registerForActivityResult(ActivityResultContracts.GetContent()) { u: Uri? ->
    if (u != null) {
      js("busy")
      thread {
        try {
          val f = File(filesDir, "${System.currentTimeMillis()}.jpg")
          contentResolver.openInputStream(u)!!.use { input -> f.outputStream().use { input.copyTo(it) } }
          runOnUiThread { read(f, "", true) }
        } catch (e: Exception) { runOnUiThread { note(R.string.photo_failed) } }
      }
    }
  }
  private val saveJson = registerForActivityResult(ActivityResultContracts.CreateDocument("application/zip")) { u -> write(u, false) }
  private val savePackDoc = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { u -> write(u, true) }
  private val saveCsv = registerForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { u -> write(u, true) }
  private val open = registerForActivityResult(ActivityResultContracts.OpenDocument()) { u ->
    if (u != null) thread {
      try { val (fn, data) = readBackup(this, u); runOnUiThread { js(fn, data) } }
      catch (e: Exception) { runOnUiThread { note(R.string.restore_failed) } }
    }
  }

  private val folder = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { u ->
    if (u != null) {
      try {
        contentResolver.takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        AutoBackup.setFolder(this, u.toString())
        js("autoStatus")
      } catch (e: SecurityException) { note(R.string.folder_failed) }
    }
  }
  private var chooser: ValueCallback<Array<Uri>>? = null
  private val cover = registerForActivityResult(ActivityResultContracts.GetContent()) { u ->
    chooser?.onReceiveValue(u?.let { arrayOf(it) }); chooser = null
  }
  fun pickFolder() = folder.launch(null)
  fun scan(mode: String) = scanner.launch(Intent(this, ScanActivity::class.java).putExtra("mode", mode))
  fun pickPhoto() = gallery.launch("image/*")
  fun pickBackup() = open.launch(arrayOf("*/*"))
  fun saveAs(data: String, csv: Boolean) {
    vm.export = data
    if (csv) saveCsv.launch("overcharge-history.csv") else saveJson.launch("overcharge-backup.zip")
  }
  fun savePack(data: String) {
    vm.export = data
    savePackDoc.launch("overcharge-pack.json")
  }
  private fun write(u: Uri?, csv: Boolean) {
    if (u == null) return
    val data = vm.export
    thread {
      val ok = try { if (csv) writeText(this, u, data) else verifyBackupAt(this, u, writeBackup(this, u, data)); data.isNotEmpty() } catch (e: Exception) { false }
      if (!ok) try { DocumentsContract.deleteDocument(contentResolver, u) } catch (e: Exception) {}
      if (!csv) AutoBackup.exported(this, ok)
      runOnUiThread { js("autoStatus"); note(if (ok) R.string.export_saved else R.string.export_failed) }
    }
  }

  fun js(fn: String, vararg args: String) {
    if (isDestroyed) return  // a late background reply; the WebView is gone
    val code = "$fn(${args.joinToString(",") { JSONObject.quote(it) }})"
    if (ready) web.evaluateJavascript(code, null) else waiting.add(code)
  }
  fun note(id: Int) = js("note", getString(id))

  private fun read(f: File, code: String, gallery: Boolean = false, aspect: Float = 0f) {
    js("busy")
    LabelReader.worker.execute {
      val r = LabelReader.read(applicationContext, f, code, gallery, aspect)
      runOnUiThread { js("scanned", r.text, Uri.fromFile(f).toString(), r.vector, r.barcode, if (code.isNotEmpty()) "1" else "", r.extra) }
    }
  }

  /* System bar area takes the theme's background; icons stay readable on it. */
  fun paintBars(bg: String) {
    val color = try { Color.parseColor("#$bg") } catch (e: Exception) { return }
    root.setBackgroundColor(color)
    val light = Color.luminance(color) > .4f
    WindowCompat.getInsetsController(window, root).apply { isAppearanceLightStatusBars = light; isAppearanceLightNavigationBars = light }
  }

  @SuppressLint("SetJavaScriptEnabled")
  fun askPush() {
    if (android.os.Build.VERSION.SDK_INT >= 33) askNotify.launch(android.Manifest.permission.POST_NOTIFICATIONS)
  }

  /* Does nothing until res/values/firebase.xml exists. */
  private fun fetchPushToken() {
    try {
      com.google.firebase.messaging.FirebaseMessaging.getInstance().token.addOnSuccessListener {
        getSharedPreferences("w", 0).edit().putString("fcm", it).apply()
      }
    } catch (e: IllegalStateException) {}
  }

  override fun onCreate(b: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(b)
    fetchPushToken()
    web = WebView(this)
    web.isVerticalScrollBarEnabled = false
    web.isHorizontalScrollBarEnabled = false
    web.settings.javaScriptEnabled = true
    web.settings.domStorageEnabled = true  // still needed to migrate data from 3.2 and earlier
    web.settings.allowFileAccess = true
    web.setBackgroundColor(Color.TRANSPARENT)
    web.webChromeClient = object : WebChromeClient() {
      override fun onConsoleMessage(m: android.webkit.ConsoleMessage): Boolean {
        if (m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR && "Uncaught" in m.message())
          v("${m.sourceId().substringAfterLast('/')}:${m.lineNumber()} ${m.message()}")
        return false
      }
      private fun v(text: String) = web.post { js("jsError", text) }
      // the page's own file inputs (cover photos) do nothing without this
      override fun onShowFileChooser(v: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
        chooser?.onReceiveValue(null)
        chooser = callback
        cover.launch(if (params.acceptTypes.any { "json" in it }) "*/*" else "image/*")
        return true
      }
    }
    web.webViewClient = object : WebViewClient() {
      // the Java bridge is exposed to whatever is loaded, so nothing but our page may load
      override fun shouldOverrideUrlLoading(v: WebView, request: android.webkit.WebResourceRequest): Boolean =
        request.url.toString().substringBefore('#').substringBefore('?') != "file:///android_asset/index.html"
      override fun onPageFinished(v: WebView, url: String) { ready = true; waiting.forEach { v.evaluateJavascript(it, null) }; waiting.clear() }
    }
    root = FrameLayout(this).apply { setBackgroundColor(getColor(R.color.volt_bg)); addView(web) }
    // keep content clear of status bar, navigation bar, cutouts and the keyboard
    ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
      val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
      view.setPadding(i.left, i.top, i.right, i.bottom)
      WindowInsetsCompat.CONSUMED
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() { web.evaluateJavascript("back()") { if (it != "true") finish() } }
    })
    web.addJavascriptInterface(Bridge(this, vm), "App")
    setContentView(root)
    // paint the saved theme straight away, before the page has loaded
    getSharedPreferences("w", 0).getString("colors", null)?.let { saved -> runCatching { paintBars(JSONObject(saved).optString("bg")) } }
    web.loadUrl("file:///android_asset/index.html")  // same address as before, so old storage is still visible
    if (b == null && intent.getBooleanExtra("add", false)) js("addMenu")
    if (b == null) shortcut(intent)
  }

  private fun shortcut(i: Intent) {
    if (i.action == "android.intent.action.VIEW_PERMISSION_USAGE" || i.action == "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE") {
      i.action = null
      startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://daniiielllll.github.io/Overcharge/privacy.html")))
    }
    i.data?.takeIf { it.scheme == "overcharge" && it.host == "auth" }?.let { uri ->
      i.data = null
      uri.getQueryParameter("code")?.let { js("cloudCallback", it) }
    }
    val action = i.getStringExtra("action") ?: return
    busyWithShortcut = true
    i.removeExtra("action")
    js("shortcut", action)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    shortcut(intent)
    if (intent.getBooleanExtra("add", false)) js("addMenu")
  }

  override fun onConfigurationChanged(c: android.content.res.Configuration) {
    super.onConfigurationChanged(c)
    js("themeRefresh")
  }

  override fun onResume() {
    super.onResume()
    js("themeRefresh")
    js("healthRefresh")
    HealthDrinks.ask(this)
    Repo.onExternalChange = { runOnUiThread { js("reload") } }
    if (ready && vm.seen != Repo.revision) js("reload")
    if (!busyWithShortcut && UndoNotice.shouldAsk(this)) {
      UndoNotice.asked(this)
      askNotify.launch(android.Manifest.permission.POST_NOTIFICATIONS)
    }
  }
  override fun onPause() { super.onPause(); Repo.onExternalChange = null; busyWithShortcut = false }

  /* The launcher icon follows the theme, switched only when leaving the app. */
  override fun onStop() {
    super.onStop()
    val want = getSharedPreferences("w", 0).getString("icon", "Default")
    val all = listOf("Default", "Red", "Blue", "Yellow", "Purple", "Green")
    if (want !in all) return
    fun set(n: String, on: Boolean) = packageManager.setComponentEnabledSetting(ComponentName(this, "$packageName.Icon$n"),
      if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
    set(want!!, true); all.filter { it != want }.forEach { set(it, false) }
  }

  override fun onDestroy() { (web.parent as? android.view.ViewGroup)?.removeView(web); web.destroy(); super.onDestroy() }
}

fun iconFor(t: String) = when {
  t == "Blue" || t == "Red Bull Original" -> "Blue"
  "Tropical" in t || t == "Mango" -> "Yellow"
  "Cassis" in t -> "Purple"
  "Apple" in t || t == "Black" -> "Green"
  "Watermelon" in t || "Classic" in t || t == "Pink" || t == "Anderei Special" -> "Red"
  else -> "Default"
}
