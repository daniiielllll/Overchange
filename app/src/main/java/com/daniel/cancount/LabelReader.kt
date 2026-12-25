package com.daniel.cancount

import android.content.Context
import android.graphics.Bitmap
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
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/* Everything slow about a photo or barcode. One thread, models loaded once. */
object LabelReader {
  class Result(val text: String, val vector: String, val barcode: String)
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

  /** Reads the label, then shrinks the file in place to a 640 px thumbnail. Call on worker. */
  fun read(c: Context, f: File, liveCode: String): Result {
    var text = ""; var vector = ""; var barcode = liveCode
    try {
      val bmp = ImageDecoder.decodeBitmap(ImageDecoder.createSource(f)) { d, info, _ ->
        d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        d.setTargetSampleSize(maxOf(1, maxOf(info.size.width, info.size.height) / 1600))
      }.copy(Bitmap.Config.ARGB_8888, false)
      for (turn in listOf(0, 90, 270)) try {
        text += Tasks.await(ocr.process(InputImage.fromBitmap(bmp, turn))).text + "\n"
        if (text.length > 120 && Regex("(?i)mg\\s*(/|per)\\s*100|0[.,]0\\d+\\s*%").containsMatchIn(text) && Regex("(?i)\\d\\s*(ml|l)\\b").containsMatchIn(text)) break
      } catch (e: Exception) {}
      for (turn in listOf(0, 90, 270)) if (barcode.isEmpty()) try { barcode = Tasks.await(barcodes.process(InputImage.fromBitmap(bmp, turn))).firstNotNullOfOrNull { it.rawValue } ?: "" } catch (e: Exception) {}
      try { vector = embed(c, bmp) } catch (e: Throwable) {}
      val k = minOf(1f, 640f / maxOf(bmp.width, bmp.height))
      val small = Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt(), (bmp.height * k).toInt(), true)
      val tmp = File(f.path + ".tmp")
      tmp.outputStream().use { small.compress(Bitmap.CompressFormat.JPEG, 82, it) }
      if (!tmp.renameTo(f)) tmp.delete()
      if (small !== bmp) small.recycle()
      bmp.recycle()
    } catch (e: Throwable) {}
    return Result(text, vector, barcode)
  }

  /** Open Food Facts product JSON, or "" when unavailable. Only the barcode is sent. */
  fun lookup(code: String): String {
    if (!code.matches(Regex("\\d{6,14}"))) return ""
    return try {
      val c = URL("https://world.openfoodfacts.org/api/v2/product/$code.json?fields=ingredients_text,ingredients_text_en,ingredients_text_ro,product_name,brands,quantity,product_quantity,nutriments").openConnection() as HttpURLConnection
      c.connectTimeout = 2500; c.readTimeout = 3500
      c.setRequestProperty("User-Agent", "Voltlog/3.5 (Android; com.daniel.cancount)")
      try { if (c.responseCode == 200) c.inputStream.use { it.reader().readText() } else "" } finally { c.disconnect() }
    } catch (e: Exception) { "" }
  }
}
