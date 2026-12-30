package com.daniel.cancount

import android.content.ClipData
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.util.Base64
import com.daniel.cancount.calc.compressText
import com.daniel.cancount.calc.decompressText
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.daniel.cancount.data.Repo
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.concurrent.thread

/* Everything the page can ask Android for. Calls arrive on a background thread. */
class Bridge(private val a: MainActivity, private val vm: MainViewModel) {
    /** Opens the Google sign-in page in the real browser; Google refuses WebViews. */
    @JavascriptInterface fun openUrl(url: String) {
        if (!url.startsWith("https://")) return
        a.runOnUiThread {
            runCatching { a.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))) }
        }
    }

  @JavascriptInterface fun hasHealth(): Boolean = android.os.Build.VERSION.SDK_INT >= 34
  @JavascriptInterface fun healthConnected(): Boolean = HealthDrinks.connected(a)
  @JavascriptInterface fun healthConnect() = a.runOnUiThread { HealthDrinks.connect(a) }
  @JavascriptInterface fun healthAnswer(id: String, yes: Boolean) {
    com.daniel.cancount.data.Repo.io.execute { HealthDrinks.answer(a.applicationContext, id, yes); a.runOnUiThread { HealthDrinks.ask(a) } }
  }
  @JavascriptInterface fun pushToken(): String = a.getSharedPreferences("w", 0).getString("fcm", "") ?: ""
  @JavascriptInterface fun askPush() { a.runOnUiThread { a.askPush() } }
  @JavascriptInterface fun load(): String = try { vm.load() } catch (e: Exception) { "" }
  @JavascriptInterface fun save(seq: Int, ops: String) { vm.save(ops) { ok -> a.runOnUiThread { a.js("saved", seq.toString(), if (ok) "1" else "") } } }
  @JavascriptInterface fun look(json: String) {
    val o = try { JSONObject(json) } catch (e: Exception) { return }
    vm.look(json)
    a.getSharedPreferences("w", 0).edit().putString("icon", iconFor(o.optString("theme"))).putBoolean("haptic", o.optBoolean("haptic", true))
      .putBoolean("strong", o.optBoolean("strong"))
      .putString("colors", o.optJSONObject("colors")?.toString()).apply()
    val bg = o.optJSONObject("colors")?.optString("bg") ?: return
    a.runOnUiThread { a.paintBars(bg) }
  }
  /** System light or dark, plus the Material You accent on Android 12 and newer. */
  @JavascriptInterface fun system(): String {
    val night = a.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK
    val o = JSONObject().put("dark", night == android.content.res.Configuration.UI_MODE_NIGHT_YES)
    if (android.os.Build.VERSION.SDK_INT >= 31)
      o.put("accent", String.format("%06x", a.getColor(android.R.color.system_accent1_500) and 0xFFFFFF))
    return o.toString()
  }
  /** Android 13 and newer: widgets, tiles and the scanner follow the chosen language too. */
  @JavascriptInterface fun lang(code: String) {
    if (android.os.Build.VERSION.SDK_INT >= 33) a.runOnUiThread {
      a.getSystemService(android.app.LocaleManager::class.java).applicationLocales = android.os.LocaleList.forLanguageTags(code)
    }
  }
  @JavascriptInterface fun savePack(text: String) { a.runOnUiThread { a.savePack(text) } }
  @JavascriptInterface fun screen(json: String) { a.runOnUiThread { vm.screen = json } }
  @JavascriptInterface fun savedScreen(): String = vm.screen
  @JavascriptInterface fun feedback(sound: Boolean, haptic: Boolean) { a.runOnUiThread { Feedback.play(a, sound, haptic) } }
  @JavascriptInterface fun tick(kind: String, strong: Boolean) { a.runOnUiThread { Feedback.buzz(a, kind, strong) } }

  @JavascriptInterface fun scan(mode: String) { a.runOnUiThread { a.scan(mode) } }
  /** Bytes used by the drink database and saved pictures. */
  @JavascriptInterface fun storage(): String {
    val db = a.getDatabasePath("voltlog.db")
    val data = listOf(db, java.io.File(db.path + "-wal")).sumOf { it.length() }
    return (data + (a.filesDir.listFiles()?.filter { it.name.endsWith(".jpg") }?.sumOf { it.length() } ?: 0L)).toString()
  }
  /** A small copy of a saved photo, so the page can read its colours. Only files the app owns. */
  @JavascriptInterface fun thumb(url: String): String = try {
    val f = File(Uri.parse(url).path!!).canonicalFile
    require(f.path.startsWith(a.filesDir.canonicalPath + File.separator))
    val o = android.graphics.BitmapFactory.Options().apply { inSampleSize = 4 }
    val bmp = android.graphics.BitmapFactory.decodeFile(f.path, o)!!
    val out = ByteArrayOutputStream()
    Bitmap.createScaledBitmap(bmp, 64, 96, true).compress(Bitmap.CompressFormat.JPEG, 90, out)
    "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
  } catch (e: Throwable) { "" }
  @JavascriptInterface fun gallery() { a.runOnUiThread { a.pickPhoto() } }
  @JavascriptInterface fun readPhoto(dataUrl: String) {
    LabelReader.worker.execute {
      val r = LabelReader.readPhoto(a.applicationContext, dataUrl)
      a.runOnUiThread { a.js("dbFill", r.text, r.barcode, r.vector, r.extra) }
    }
  }
  @JavascriptInterface fun catalog(): String = LabelReader.catalog(a)
  @JavascriptInterface fun lookup(code: String) { thread { val body = LabelReader.lookup(a, code); a.runOnUiThread { a.js("looked", code, body) } } }

  @JavascriptInterface fun export(state: String) { a.runOnUiThread { a.saveAs(state, csv = false) } }
  @JavascriptInterface fun exportCsv(text: String) { a.runOnUiThread { a.saveAs(text, csv = true) } }
  @JavascriptInterface fun restore() { a.runOnUiThread { a.pickBackup() } }

  /** Deletes photos older than a day that no drink uses. */
  @JavascriptInterface fun clean(used: String) {
    thread {
      // On any bad input nothing is deleted.
      try {
        val list = JSONArray(used)
        val keep = (0 until list.length()).map { Uri.parse(list.getString(it)).path }.toSet()
        a.filesDir.listFiles()?.filter { it.name.endsWith(".jpg") && it.path !in keep && System.currentTimeMillis() - it.lastModified() > 86400000 }?.forEach { it.delete() }
      } catch (e: Exception) {}
    }
  }

  @JavascriptInterface fun share(png: String) {
    a.runOnUiThread {
      try {
        val dir = File(a.filesDir, "share").apply { mkdirs() }
        dir.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 3_600_000 }?.forEach { it.delete() }
        File(a.filesDir, "wrapped.png").delete() // left over from older versions
        val f = File(dir, "wrapped-${System.currentTimeMillis()}.png"); f.writeBytes(Base64.decode(png, Base64.DEFAULT))
        val uri = FileProvider.getUriForFile(a, "${a.packageName}.files", f)
        val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = ClipData.newRawUri("", uri)
        a.startActivity(Intent.createChooser(send, a.getString(R.string.share)))
      } catch (e: Exception) { a.note(R.string.share_failed) }
    }
  }

  @JavascriptInterface fun compress(text: String): String = compressText(text)
  @JavascriptInterface fun decompress(payload: String): String = decompressText(payload)

  @JavascriptInterface fun lastExternal(): String = try { Repo.lastExternal(a) } catch (e: Exception) { "" }
  @JavascriptInterface fun clearLastExternal(t: String) { Repo.clearLastExternal(a.applicationContext, t.toLongOrNull() ?: return) }
  @JavascriptInterface fun undoExternal(t: String) {
    try { Repo.undoExternal(a, t.toLongOrNull() ?: return) } catch (e: Exception) { a.runOnUiThread { a.js("note", "Could not undo that drink.") } }
    refreshOutside(a.applicationContext)
  }

  @JavascriptInterface fun autoBackup(): String = AutoBackup.state(a)
  @JavascriptInterface fun autoSchedule(every: String) { AutoBackup.schedule(a.applicationContext, every) }
  @JavascriptInterface fun autoKeep(n: Int) { AutoBackup.setKeep(a, n) }
  @JavascriptInterface fun chooseFolder() { a.runOnUiThread { a.pickFolder() } }
  @JavascriptInterface fun backupNow() { thread { AutoBackup.run(a.applicationContext); a.runOnUiThread { a.js("autoStatus") } } }

  @JavascriptInterface fun qr(text: String): String = try {
    val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 800, 800, mapOf(EncodeHintType.CHARACTER_SET to "UTF-8"))
    val pixels = IntArray(m.width * m.height) { if (m.get(it % m.width, it / m.width)) -0x1000000 else -1 }
    val bmp = Bitmap.createBitmap(pixels, m.width, m.height, Bitmap.Config.RGB_565)
    val out = ByteArrayOutputStream(); bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
    Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
  } catch (e: Exception) { "" }
}
