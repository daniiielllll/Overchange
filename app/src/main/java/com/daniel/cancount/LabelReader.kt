package com.daniel.cancount

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.util.Base64
import android.graphics.ImageDecoder
import com.google.android.gms.tasks.Tasks
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.imageembedder.ImageEmbedder
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.daniel.cancount.calc.validBarcode
import com.daniel.cancount.calc.barcodeVariants
import com.daniel.cancount.calc.packCache
import com.daniel.cancount.calc.readCache
import com.daniel.cancount.calc.ERROR_TTL
import com.daniel.cancount.calc.HIT_TTL
import com.daniel.cancount.calc.MISS_TTL
import com.daniel.cancount.data.Repo
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/* Everything slow about a photo or barcode. One thread, models loaded once. */
object LabelReader {
  class Result(val text: String, val vector: String, val barcode: String, val extra: String)
  val worker = Executors.newSingleThreadExecutor()
  private var embedder: ImageEmbedder? = null
  private val ocr by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
  private val barcodes by lazy { BarcodeScanning.getClient(com.google.mlkit.vision.barcode.BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E).build()) }

  private fun embed(c: Context, bmp: Bitmap): String {
    val e = embedder ?: ImageEmbedder.createFromOptions(c.applicationContext, ImageEmbedder.ImageEmbedderOptions.builder()
      .setBaseOptions(BaseOptions.builder().setModelAssetPath("embed.tflite").build())
      .setL2Normalize(true).setQuantize(true).build()).also { embedder = it }
    return JSONArray(e.embed(BitmapImageBuilder(bmp).build()).embeddingResult().embeddings()[0].quantizedEmbedding().map { it.toInt() }).toString()
  }

  /** The bundled barcode list, or "" if it cannot be read. */
  fun catalog(c: Context): String = try { c.assets.open("catalog.json").bufferedReader().use { it.readText() } } catch (e: Exception) { "" }

  private fun inCatalog(c: Context, code: String): Boolean = try {
    val codes = JSONObject(catalog(c)).getJSONObject("codes")
    barcodeVariants(code).any(codes::has)
  } catch (e: Exception) { false }

  /** Text and barcode from a chosen photo (a data: URL). Nothing is written to disk. Call on worker. */
  fun readPhoto(c: Context, dataUrl: String): Result {
    var text = ""; var barcode = ""; var vector = ""
    val extra = JSONObject()
    try {
      val bytes = android.util.Base64.decode(dataUrl.substringAfter(','), android.util.Base64.DEFAULT)
      val bmp = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)!!
      for (turn in listOf(0, 90, 270)) {
        try { text += Tasks.await(ocr.process(InputImage.fromBitmap(bmp, turn))).text + "\n" } catch (e: Exception) {}
        if (barcode.isEmpty()) try { barcode = Tasks.await(barcodes.process(InputImage.fromBitmap(bmp, turn))).firstNotNullOfOrNull { it.rawValue } ?: "" } catch (e: Exception) {}
      }
      // the same centre cut as a gallery scan, so the two fingerprints compare
      val cw = (bmp.width * 0.8).toInt()
      val ch = (bmp.height * 0.8).toInt()
      val cut = Bitmap.createBitmap(bmp, (bmp.width - cw) / 2, (bmp.height - ch) / 2, cw, ch)
      vector = embed(c, cut)
      inspect(cut, extra)
      if (cut !== bmp) cut.recycle()
      bmp.recycle()
    } catch (e: Throwable) {}
    return Result(text, vector, barcode, extra.toString())
  }

  /** Reads the label, then shrinks the file in place to a 640 px thumbnail. Call on worker. */
  fun read(c: Context, f: File, liveCode: String, gallery: Boolean, aspect: Float = 0f): Result {
    val extra = JSONObject()
    var text = ""; var vector = ""; var barcode = liveCode
    // saved can: only shrink the photo
    val known = liveCode.isNotEmpty() && try { liveCode in Repo.knownCodes(c) } catch (e: Exception) { false }
    // A listed barcode needs no text reading, but the can's picture is still learned.
    val listed = liveCode.isNotEmpty() && inCatalog(c, liveCode)
    try {
      val bmp = ImageDecoder.decodeBitmap(ImageDecoder.createSource(f)) { d, info, _ ->
        d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        d.setTargetSampleSize(maxOf(1, maxOf(info.size.width, info.size.height) / 1600))
      }.copy(Bitmap.Config.ARGB_8888, false)
      for (turn in if (known || listed) emptyList() else listOf(0, 90, 270)) try {
        text += Tasks.await(ocr.process(InputImage.fromBitmap(bmp, turn))).text + "\n"
        if (text.length > 120 && Regex("(?i)mg\\s*(/|per)\\s*100|0[.,]0\\d+\\s*%").containsMatchIn(text) && Regex("(?i)(?<![\\d.,])((250|330|355|400|473|500)\\s*ml|0[.,](250?|330?|355|473|50{0,2})\\s*l)\\b").containsMatchIn(text)) break
      } catch (e: Exception) {}
      for (turn in listOf(0, 90, 270)) if (barcode.isEmpty()) try { barcode = Tasks.await(barcodes.process(InputImage.fromBitmap(bmp, turn))).firstNotNullOfOrNull { it.rawValue } ?: "" } catch (e: Exception) {}
      var crop: Bitmap? = null
      var shot: Bitmap? = null
      if (!known) try {
        // Cut to what the preview showed (FILL_CENTER) first; a no-op if the camera already did.
        var vw = bmp.width; var vh = bmp.height
        if (!gallery && aspect > 0f) {
          if (vw > vh * aspect) vw = (vh * aspect).toInt() else vh = (vw / aspect).toInt()
        }
        val cw = (vw * if (gallery) 0.8 else 0.6).toInt()
        val ch = (vh * if (gallery) 0.8 else 0.75).toInt()
        val cut = Bitmap.createBitmap(bmp, (bmp.width - cw) / 2, (bmp.height - ch) / 2, cw, ch)
        crop = cut
        vector = embed(c, cut)
        extra.put("full", JSONArray(embed(c, bmp)))
        inspect(cut, extra)
        if (liveCode.isEmpty()) {
          val s = minOf(1f, 600f / maxOf(cw, ch))
          val ref = File(c.filesDir, "ref_${System.currentTimeMillis()}.jpg")
          val part = File(ref.path + ".tmp")
          val scaled = Bitmap.createScaledBitmap(cut, (cw * s).toInt(), (ch * s).toInt(), true)
          shot = scaled
          part.outputStream().use { scaled.compress(Bitmap.CompressFormat.JPEG, 82, it) }
          if (part.renameTo(ref)) extra.put("ref", Uri.fromFile(ref).toString()) else part.delete()
        }
      } catch (e: Throwable) {
      } finally {
        if (shot !== crop && shot !== bmp) shot?.recycle()
        if (crop !== bmp) crop?.recycle()
      }
      val k = minOf(1f, 640f / maxOf(bmp.width, bmp.height))
      val small = Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt(), (bmp.height * k).toInt(), true)
      val tmp = File(f.path + ".tmp")
      tmp.outputStream().use { small.compress(Bitmap.CompressFormat.JPEG, 82, it) }
      if (!tmp.renameTo(f)) tmp.delete()
      if (small !== bmp) small.recycle()
      bmp.recycle()
    } catch (e: Throwable) {}
    return Result(text, vector, barcode, if (known) "" else extra.toString())
  }

  /** Colour histogram (16 hues, then black, dark grey, silver, white) and a blur or glare flag. */
  private fun inspect(crop: Bitmap, out: JSONObject) {
    val w = 160
    val h = maxOf(3, crop.height * w / crop.width)
    val px = IntArray(w * h)
    val thumb = Bitmap.createScaledBitmap(crop, w, h, true)
    try { thumb.getPixels(px, 0, w, 0, 0, w, h) } finally { if (thumb !== crop) thumb.recycle() }
    val mask = canMask(px, w, h)
    val bins = FloatArray(20); val gray = FloatArray(w * h); val hsv = FloatArray(3)
    var glare = 0; var used = 0
    for (i in px.indices) {
      Color.colorToHSV(px[i], hsv)
      val (hue, s, v) = hsv
      gray[i] = 0.299f * Color.red(px[i]) + 0.587f * Color.green(px[i]) + 0.114f * Color.blue(px[i])
      if (v > 0.94f && s < 0.15f) glare++
      if (!mask[i]) continue
      val bin = if (s >= 0.22f && v >= 0.12f) (hue / 22.5f).toInt().coerceIn(0, 15)
        else if (v < 0.2f) 16 else if (v < 0.45f) 17 else if (v < 0.72f) 18 else 19
      bins[bin]++; used++
    }
    var sum = 0.0; var squares = 0.0
    for (y in 1 until h - 1) for (x in 1 until w - 1) {
      val i = y * w + x
      val l = (gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i]).toDouble()
      sum += l; squares += l * l
    }
    val n = ((w - 2) * (h - 2)).toDouble()
    val sharpness = squares / n - (sum / n) * (sum / n)
    out.put("bad", sharpness < MIN_SHARPNESS || glare > px.size * MAX_GLARE)
    if (used > 0) out.put("h", Base64.encodeToString(ByteArray(20) { Math.round(bins[it] * 255 / used).toByte() }, Base64.NO_WRAP))
  }

  /* The same cut-out as canMask in calc.js: background is what the photo's edges show. */
  private fun canMask(px: IntArray, w: Int, h: Int): BooleanArray {
    val n = w * h
    val bin = IntArray(n) { (Color.red(px[it]) shr 6) * 16 + (Color.green(px[it]) shr 6) * 4 + (Color.blue(px[it]) shr 6) }
    val mid = IntArray(64); val edge = IntArray(64)
    var mids = 0; var edges = 0
    for (i in 0 until n) {
      val x = (i % w).toFloat() / w; val y = (i / w).toFloat() / h
      if (x > 0.38f && x < 0.62f && y > 0.3f && y < 0.75f) { mid[bin[i]]++; mids++ }
      else if (x < 0.18f || x > 0.82f || y < 0.1f) { edge[bin[i]]++; edges++ }
    }
    fun skin(c: Int): Boolean {
      val r = Color.red(c); val g = Color.green(c); val b = Color.blue(c)
      val d = r - minOf(g, b)
      return r > 90 && r > g && g >= b && d > 0.2f * r && d < 0.62f * r && g - b < 0.7f * d
    }
    fun fits(i: Int): Boolean {
      val x = (i % w).toFloat() / w
      return x > 0.15f && x < 0.85f && !skin(px[i]) &&
        mid[bin[i]].toFloat() / maxOf(1, mids) > 0.6f * edge[bin[i]] / maxOf(1, edges)
    }
    val mask = BooleanArray(n)
    val todo = IntArray(n); var top = 0
    fun add(i: Int) { if (i in 0 until n && !mask[i] && fits(i)) { mask[i] = true; todo[top++] = i } }
    for (y in (h * 0.3f).toInt() until (h * 0.75f).toInt()) for (x in (w * 0.42f).toInt() until (w * 0.58f).toInt()) add(y * w + x)
    while (top > 0) {
      val i = todo[--top]
      if (i % w > 0) add(i - 1)
      if (i % w < w - 1) add(i + 1)
      add(i - w); add(i + w)
    }
    if (mask.count { it } < n * 0.04f) for (i in 0 until n) {
      val x = (i % w).toFloat() / w; val y = (i / w).toFloat() / h
      mask[i] = x > 0.35f && x < 0.65f && y > 0.25f && y < 0.8f
    }
    return mask
  }

  private const val MIN_SHARPNESS = 60.0
  private const val MAX_LOOKUP = 512 * 1024
  private const val MAX_GLARE = 0.30

  /** Open Food Facts product JSON, or "" when unavailable. Only the barcode is sent. */
  fun lookup(c0: Context, code: String): String {
    if (!validBarcode(code)) return ""
    val cache = c0.getSharedPreferences("off", 0)
    readCache(cache.getString(code, null), System.currentTimeMillis())?.let { return it }
    var ttl = ERROR_TTL
    var body = ""
    val version = try { c0.packageManager.getPackageInfo(c0.packageName, 0).versionName } catch (e: Exception) { "?" }
    try {
      val fields = "product_name,product_name_en,product_name_ro,product_name_hu,product_name_de,generic_name,brands,quantity," +
        "product_quantity,serving_size,serving_quantity,nutriments,ingredients_text,ingredients_text_en,ingredients_text_ro," +
        "ingredients_text_hu,ingredients_text_de"
      val c = URL("https://world.openfoodfacts.org/api/v2/product/$code.json?fields=$fields").openConnection() as HttpURLConnection
      c.connectTimeout = 2500; c.readTimeout = 3500
      c.setRequestProperty("User-Agent", "Overcharge/$version (Android; com.daniel.cancount)")
      try {
        when (c.responseCode) {
          200 -> {
            val bytes = c.inputStream.use { input ->
              val out = java.io.ByteArrayOutputStream(); val buf = ByteArray(8192)
              while (true) {
                val n = input.read(buf); if (n < 0) break
                require(out.size() + n <= MAX_LOOKUP)
                out.write(buf, 0, n)
              }
              out.toByteArray()
            }
            body = String(bytes, Charsets.UTF_8); ttl = HIT_TTL
          }
          404 -> ttl = MISS_TTL
        }
      } finally { c.disconnect() }
    } catch (e: Exception) { body = ""; ttl = ERROR_TTL }
    val edit = cache.edit()
    if (cache.all.size >= 200) {
      val now = System.currentTimeMillis()
      val expired = cache.all.keys.filter { readCache(cache.getString(it, null), now) == null }
      // drop expired answers; only if there are too few, drop some live ones too
      (expired + (cache.all.keys - expired.toSet()).take(maxOf(0, 50 - expired.size))).forEach { edit.remove(it) }
    }
    edit.putString(code, packCache(body, System.currentTimeMillis() + ttl)).apply()
    return body
  }
}
