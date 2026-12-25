package com.daniel.cancount

import android.content.ClipData
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.concurrent.thread

/* Everything the page can ask Android for. Calls arrive on a background thread. */
class Bridge(private val a: MainActivity, private val vm: MainViewModel) {
  @JavascriptInterface fun load(): String = try { vm.load() } catch (e: Exception) { "" }
  @JavascriptInterface fun save(seq: Int, ops: String) { vm.save(ops) { ok -> a.runOnUiThread { a.js("saved", seq.toString(), if (ok) "1" else "") } } }
  @JavascriptInterface fun look(json: String) {
    vm.look(json)
    val o = JSONObject(json)
    a.getSharedPreferences("w", 0).edit().putString("icon", iconFor(o.optString("theme"))).apply()
    a.runOnUiThread { a.paintBars(o.getJSONObject("colors").getString("bg")) }
  }
  @JavascriptInterface fun screen(json: String) { a.runOnUiThread { vm.screen = json } }
  @JavascriptInterface fun savedScreen(): String = vm.screen
  @JavascriptInterface fun feedback(sound: Boolean, haptic: Boolean) { a.runOnUiThread { Feedback.play(a, sound, haptic) } }

  @JavascriptInterface fun scan(mode: String) { a.runOnUiThread { a.scan(mode) } }
  @JavascriptInterface fun gallery() { a.runOnUiThread { a.pickPhoto() } }
  @JavascriptInterface fun lookup(code: String) { thread { val body = LabelReader.lookup(code); a.runOnUiThread { a.js("looked", code, body) } } }

  @JavascriptInterface fun export(state: String) { a.runOnUiThread { a.saveAs(state, csv = false) } }
  @JavascriptInterface fun exportCsv(text: String) { a.runOnUiThread { a.saveAs(text, csv = true) } }
  @JavascriptInterface fun restore() { a.runOnUiThread { a.pickBackup() } }

  /** Deletes photos older than a day that no drink uses. */
  @JavascriptInterface fun clean(used: String) {
    thread {
      val list = JSONArray(used)
      val keep = (0 until list.length()).map { Uri.parse(list.getString(it)).path }.toSet()
      a.filesDir.listFiles()?.filter { it.name.endsWith(".jpg") && it.path !in keep && System.currentTimeMillis() - it.lastModified() > 86400000 }?.forEach { it.delete() }
    }
  }

  @JavascriptInterface fun share(png: String) {
    a.runOnUiThread {
      try {
        val f = File(a.filesDir, "wrapped.png"); f.writeBytes(Base64.decode(png, Base64.DEFAULT))
        val uri = FileProvider.getUriForFile(a, "${a.packageName}.files", f)
        val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = ClipData.newRawUri("", uri)
        a.startActivity(Intent.createChooser(send, a.getString(R.string.share)))
      } catch (e: Exception) { a.note(R.string.share_failed) }
    }
  }

  @JavascriptInterface fun qr(text: String): String = try {
    val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 600, 600, mapOf(EncodeHintType.CHARACTER_SET to "UTF-8"))
    val pixels = IntArray(m.width * m.height) { if (m.get(it % m.width, it / m.width)) -0x1000000 else -1 }
    val bmp = Bitmap.createBitmap(pixels, m.width, m.height, Bitmap.Config.RGB_565)
    val out = ByteArrayOutputStream(); bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
    Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
  } catch (e: Exception) { "" }
}
