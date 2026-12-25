package com.daniel.cancount

import android.net.Uri
import android.os.Bundle
import android.webkit.*
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.core.content.FileProvider
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONObject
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
    if (u != null) contentResolver.openOutputStream(u)?.use { it.write(backup.toByteArray()) }
  }
  private val load = registerForActivityResult(OpenDocument()) { u ->
    if (u != null) contentResolver.openInputStream(u)?.use { js("restore", it.reader().readText()) }
  }

  private fun js(fn: String, vararg a: String) =
    web.evaluateJavascript("$fn(${a.joinToString(",") { JSONObject.quote(it) }})", null)

  private fun read(f: File) {
    val path = Uri.fromFile(f).toString()
    try {
      TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        .process(InputImage.fromFilePath(this, Uri.fromFile(f)))
        .addOnSuccessListener { js("scanned", it.text, path) }
        .addOnFailureListener { js("scanned", "", path) }
    } catch (e: Exception) { js("scanned", "", path) }
  }

  override fun onCreate(b: Bundle?) {
    super.onCreate(b)
    web = WebView(this)
    web.settings.javaScriptEnabled = true
    web.settings.domStorageEnabled = true
    web.settings.allowFileAccess = true
    web.webChromeClient = WebChromeClient()
    web.addJavascriptInterface(object {
      @JavascriptInterface fun camera() = runOnUiThread {
        getSharedPreferences("p", 0).edit().putString("shot", "${System.currentTimeMillis()}.jpg").commit()
        camera.launch(FileProvider.getUriForFile(this@MainActivity, "$packageName.files", shot))
      }
      @JavascriptInterface fun gallery() = runOnUiThread { gallery.launch("image/*") }
      @JavascriptInterface fun export(d: String) = runOnUiThread { backup = d; save.launch("energymax-backup.json") }
      @JavascriptInterface fun restore() = runOnUiThread { load.launch(arrayOf("*/*")) }
    }, "App")
    setContentView(web)
    web.loadUrl("file:///android_asset/index.html")
  }
}
