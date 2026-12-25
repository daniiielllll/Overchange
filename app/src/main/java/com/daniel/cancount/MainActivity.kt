package com.daniel.cancount

import android.net.Uri
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ClipData
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.google.mlkit.vision.barcode.BarcodeScanning
import android.util.Base64
import androidx.activity.OnBackPressedCallback
import com.google.android.gms.tasks.Tasks
import android.os.Bundle
import android.webkit.*
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.core.content.FileProvider
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONObject
import org.json.JSONArray
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.imageembedder.ImageEmbedder
import java.io.File

class MainActivity : ComponentActivity() {
  private lateinit var web: WebView
  private var backup = ""
  private val shot get() = File(filesDir, getSharedPreferences("p", 0).getString("shot", "x.jpg")!!)
  private val camera = registerForActivityResult(TakePicture()) { ok -> if (ok) read(shot) }
  private val gallery = registerForActivityResult(GetContent()) { u: Uri? ->
    if (u != null) {
      val f = File(filesDir, "${System.currentTimeMillis()}.jpg")
      contentResolver.openInputStream(u)?.use { i -> f.outputStream().use { i.copyTo(it) } }
      read(f)
    }
  }
  private val save = registerForActivityResult(CreateDocument("application/json")) { u ->
    if (u != null) Thread { try {
      val d = JSONObject(backup); val l = d.getJSONArray("log")
      for (i in 0 until l.length()) { val e = l.getJSONObject(i)
        val f = File(Uri.parse(e.optString("photo")).path ?: "")
        if (f.isFile) e.put("img", Base64.encodeToString(f.readBytes(), Base64.NO_WRAP)) }
      contentResolver.openOutputStream(u)!!.use { it.write(d.toString().toByteArray()) }
      runOnUiThread { js("note", "Backup saved") }
    } catch (e: Throwable) { runOnUiThread { js("note", "Backup failed") } } }.start()
  }
  private val load = registerForActivityResult(OpenDocument()) { u ->
    if (u != null) Thread { try {
      val d = JSONObject(contentResolver.openInputStream(u)!!.use { it.reader().readText() }); val l = d.getJSONArray("log")
      for (i in 0 until l.length()) { val e = l.getJSONObject(i)
        if (e.has("img")) { val f = File(filesDir, "r${e.getLong("t")}.jpg")
          f.writeBytes(Base64.decode(e.getString("img"), Base64.DEFAULT))
          e.put("photo", Uri.fromFile(f).toString()); e.remove("img") } }
      runOnUiThread { js("restore", d.toString()) }
    } catch (e: Throwable) { runOnUiThread { js("note", "That file could not be restored") } } }.start()
  }

  private var ready = false
  private val pending = mutableListOf<String>()
  private fun js(fn: String, vararg a: String) {
    val code = "$fn(${a.joinToString(",") { JSONObject.quote(it) }})"
    if (ready) web.evaluateJavascript(code, null) else pending.add(code)
  }

  private val embedder by lazy {
    ImageEmbedder.createFromOptions(this, ImageEmbedder.ImageEmbedderOptions.builder()
      .setBaseOptions(BaseOptions.builder().setModelAssetPath("embed.tflite").build())
      .setL2Normalize(true).setQuantize(true).build())
  }

  private fun read(f: File) {
    js("busy")
    Thread {
      var text = ""; var vec = ""; var bar = ""
      try {
        val bmp = ImageDecoder.decodeBitmap(ImageDecoder.createSource(f)) { d, info, _ ->
          d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
          d.setTargetSampleSize(maxOf(1, maxOf(info.size.width, info.size.height) / 1600))
        }.copy(Bitmap.Config.ARGB_8888, false)
        val ocr = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        for (turn in listOf(0, 90, 270)) try { text += Tasks.await(ocr.process(InputImage.fromBitmap(bmp, turn))).text + "\n" } catch (e: Throwable) {}
        ocr.close()
        try { bar = Tasks.await(BarcodeScanning.getClient().process(InputImage.fromBitmap(bmp, 0))).firstNotNullOfOrNull { it.rawValue } ?: "" } catch (e: Throwable) {}
        try { vec = JSONArray(embedder.embed(BitmapImageBuilder(bmp).build()).embeddingResult().embeddings()[0].quantizedEmbedding().map { it.toInt() }).toString() } catch (e: Throwable) {}
        val k = minOf(1f, 640f / maxOf(bmp.width, bmp.height))
        f.outputStream().use { Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt(), (bmp.height * k).toInt(), true).compress(Bitmap.CompressFormat.JPEG, 65, it) }
      } catch (e: Throwable) {}
      runOnUiThread { js("scanned", text, Uri.fromFile(f).toString(), vec, bar) }
    }.start()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    if (intent.getBooleanExtra("add", false)) js("addMenu")
  }

  override fun onCreate(b: Bundle?) {
    super.onCreate(b)
    web = WebView(this)
    web.settings.javaScriptEnabled = true
    web.settings.domStorageEnabled = true
    web.settings.allowFileAccess = true
    web.webChromeClient = WebChromeClient()
    web.webViewClient = object : WebViewClient() {
      override fun onPageFinished(v: WebView, url: String) { ready = true; pending.forEach { v.evaluateJavascript(it, null) }; pending.clear() }
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() { web.evaluateJavascript("back()") { if (it != "true") finish() } }
    })
    web.addJavascriptInterface(object {
      @JavascriptInterface fun camera() = runOnUiThread {
        getSharedPreferences("p", 0).edit().putString("shot", "${System.currentTimeMillis()}.jpg").commit()
        try { camera.launch(FileProvider.getUriForFile(this@MainActivity, "$packageName.files", shot)) } catch (e: Exception) { js("note", "No camera app found") }
      }
      @JavascriptInterface fun gallery() = runOnUiThread { gallery.launch("image/*") }
      @JavascriptInterface fun export(d: String) = runOnUiThread { backup = d; save.launch("energymax-backup.json") }
      @JavascriptInterface fun clean(used: String) { Thread {
        val a = JSONArray(used); val keep = (0 until a.length()).map { Uri.parse(a.getString(it)).path }.toSet()
        filesDir.listFiles()?.filter { it.name.endsWith(".jpg") && it.path !in keep && System.currentTimeMillis() - it.lastModified() > 86400000 }?.forEach { it.delete() }
      }.start() }
      @JavascriptInterface fun widget(date: String, mg: Int, cans: String, ml: String) {
        getSharedPreferences("w", 0).edit().putString("date", date).putString("mg", "$mg mg").putString("rest", "Cans $cans  ·  Quantity $ml ml").apply()
        drawWidget(this@MainActivity)
      }
      @JavascriptInterface fun share(png: String) = runOnUiThread {
        try {
          val f = File(filesDir, "wrapped.png"); f.writeBytes(Base64.decode(png, Base64.DEFAULT))
          val u = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", f)
          val i = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          i.clipData = ClipData.newRawUri("", u)
          startActivity(Intent.createChooser(i, "Share"))
        } catch (e: Exception) { js("note", "Could not share the image") }
      }
      @JavascriptInterface fun restore() = runOnUiThread { load.launch(arrayOf("*/*")) }
    }, "App")
    setContentView(web)
    web.loadUrl("file:///android_asset/index.html")
    if (b == null && intent.getBooleanExtra("add", false)) js("addMenu")
  }
}

fun drawWidget(c: Context) {
  val m = AppWidgetManager.getInstance(c)
  val p = c.getSharedPreferences("w", 0)
  val today = p.getString("date", "") == java.time.LocalDate.now().toString()
  val v = RemoteViews(c.packageName, R.layout.widget)
  v.setTextViewText(R.id.mg, if (today) p.getString("mg", "0 mg") else "0 mg")
  v.setTextViewText(R.id.rest, if (today) p.getString("rest", "") else "Cans 0  ·  Quantity 0 ml")
  val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), flags))
  v.setOnClickPendingIntent(R.id.add, PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java).setAction("add").putExtra("add", true), flags))
  m.updateAppWidget(ComponentName(c, CanWidget::class.java), v)
}

class CanWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) = drawWidget(context)
}
