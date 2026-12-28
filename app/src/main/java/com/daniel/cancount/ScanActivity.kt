package com.daniel.cancount

import android.Manifest
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.app.AlertDialog
import android.os.SystemClock
import androidx.activity.OnBackPressedCallback
import com.google.mlkit.vision.barcode.ZoomSuggestionOptions
import org.json.JSONArray
import org.json.JSONObject
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.view.View
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Bundle
import android.util.Size
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import android.view.Gravity
import android.widget.Button
import com.daniel.cancount.calc.validBarcode
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.io.File
import java.util.concurrent.Executors

/* Live CameraX preview. Mode "can": barcode or a label snapshot. Mode "qr": a friend's Overcharge code. */
class ScanActivity : ComponentActivity() {
  private val worker = Executors.newSingleThreadExecutor()
  private lateinit var camera: LifecycleCameraController
  private lateinit var scanner: BarcodeScanner
  private var seen = ""
  private var hits = 0
  private var torch = false
  private var haul = false
  private var guide: Guide? = null
  private var haulBar: LinearLayout? = null
  private var haulText: TextView? = null
  private val order = mutableListOf<String>()
  private val lastSeen = HashMap<String, Long>()
  private var misses = 0
  private var busy = 0
  private var destroyed = false
  private val lock = Any()
  @Volatile private var done = false
  private val qr get() = intent.getStringExtra("mode") == "qr"
  private val permission = registerForActivityResult(RequestPermission()) { ok ->
    if (ok) start() else { Toast.makeText(this, getString(R.string.camera_needed), Toast.LENGTH_LONG).show(); finish() }
  }
  private lateinit var view: PreviewView
  /* The page's current theme, saved by Bridge.look(). */
  private val palette by lazy { try { JSONObject(getSharedPreferences("w", 0).getString("colors", "{}")!!) } catch (e: Exception) { JSONObject() } }
  private fun themed(name: String, fallback: Int) = try { Color.parseColor("#" + palette.getString(name)) } catch (e: Exception) { fallback }
  private val page by lazy { themed("bg", getColor(R.color.volt_bg)) }
  private val card by lazy { themed("card", getColor(R.color.volt_bg)) }
  private val accent by lazy { themed("a", getColor(R.color.volt_neon)) }
  private val onAccent by lazy { themed("on", getColor(R.color.volt_bg)) }
  private val ink by lazy { themed("fg", Color.WHITE) }
  private val muted by lazy { themed("mute", 0xFFA5AEBB.toInt()) }
  private val light get() = Color.luminance(page) > .4f
  private fun faded(color: Int, alpha: Int) = (color and 0x00FFFFFF) or (alpha shl 24)

  override fun onCreate(b: Bundle?) {
    super.onCreate(b)
    view = PreviewView(this)
    val root = FrameLayout(this).apply { setBackgroundColor(page); if (qr) addView(view) }
    val bar = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(px(20), px(16), px(20), px(14))
      background = GradientDrawable().apply {
        setColor(faded(card, 0xF2))
        val r = px(28).toFloat()
        cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
      }
    }
    bar.addView(TextView(this).apply {
      text = getString(if (qr) R.string.scan_friend else R.string.scan_can)
      setTextColor(ink); textSize = 16f; gravity = Gravity.CENTER; setPadding(0, 0, 0, px(14))
    })
    fun full(height: Int) = LinearLayout.LayoutParams(-1, px(height)).apply { topMargin = px(8) }
    if (!qr) {
      val row = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL; visibility = View.GONE; setPadding(0, 0, 0, px(4)) }
      haulText = TextView(this).apply { setTextColor(accent); textSize = 16f }
      row.addView(haulText, LinearLayout.LayoutParams(0, -2, 1f))
      row.addView(pill(getString(R.string.undo_last)) { order.removeLastOrNull(); showQueue() }, LinearLayout.LayoutParams(-2, px(44)))
      row.addView(pill(getString(R.string.done), Look.MAIN) { sendBatch() }, LinearLayout.LayoutParams(-2, px(44)).apply { marginStart = px(8) })
      haulBar = row
      bar.addView(row)

      bar.addView(pill(getString(R.string.snap_label), Look.MAIN) { if (!haul && !done && ::camera.isInitialized) { done = true; snap("") } }, full(56))

      val toggles = LinearLayout(this)
      toggles.addView(pill(getString(R.string.torch_off)) {
        if (::camera.isInitialized) {
          torch = !torch
          camera.enableTorch(torch)
          text = getString(if (torch) R.string.torch_on else R.string.torch_off)
          dress(this, if (torch) Look.ON else Look.PLAIN)
        }
      }, LinearLayout.LayoutParams(0, -1, 1f))
      toggles.addView(pill(getString(R.string.haul_off)) {
        if (order.isNotEmpty()) Toast.makeText(this@ScanActivity, R.string.haul_locked, Toast.LENGTH_SHORT).show()
        else {
          haul = !haul
          text = getString(if (haul) R.string.haul_on else R.string.haul_off)
          dress(this, if (haul) Look.ON else Look.PLAIN)
          row.visibility = if (haul) View.VISIBLE else View.GONE
          showQueue()
        }
      }, LinearLayout.LayoutParams(0, -1, 1f).apply { marginStart = px(8) })
      bar.addView(toggles, full(52))
    }
    bar.addView(pill(getString(R.string.cancel), Look.QUIET) { leave() }, full(48))
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() = leave()
    })
    if (qr) root.addView(bar, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
    else {
      // The preview ends above the buttons, so the guide matches the centre crop of the saved photo.
      val stage = FrameLayout(this).apply { setBackgroundColor(Color.BLACK); addView(view); addView(Guide(this@ScanActivity, accent).also { guide = it }) }
      root.addView(LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        addView(stage, LinearLayout.LayoutParams(-1, 0, 1f))
        addView(bar, LinearLayout.LayoutParams(-1, -2))
      })
    }
    ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
      val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      v.setPadding(i.left, i.top, i.right, i.bottom); insets
    }
    setContentView(root)
    WindowCompat.getInsetsController(window, root).apply { isAppearanceLightStatusBars = light; isAppearanceLightNavigationBars = light }
    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) start() else permission.launch(Manifest.permission.CAMERA)
  }

  private enum class Look { MAIN, PLAIN, ON, QUIET }
  private fun px(dp: Int) = (dp * resources.displayMetrics.density).toInt()

  private fun pill(label: String, look: Look = Look.PLAIN, click: Button.() -> Unit): Button {
    val b = Button(this)
    b.text = label
    b.isAllCaps = false
    b.textSize = 15f
    b.stateListAnimator = null
    b.setPadding(px(16), 0, px(16), 0)
    dress(b, look)
    b.setOnClickListener { b.click() }
    return b
  }

  private fun dress(b: Button, look: Look) {
    val shape = GradientDrawable().apply {
      cornerRadius = px(16).toFloat()
      setColor(when (look) { Look.MAIN -> accent; Look.PLAIN -> faded(ink, 0x1F); Look.ON -> faded(accent, 0x33); Look.QUIET -> Color.TRANSPARENT })
      if (look == Look.ON) setStroke(px(1), accent)
    }
    if (look == Look.MAIN) {
      shape.orientation = GradientDrawable.Orientation.TOP_BOTTOM
      shape.colors = intArrayOf(Color.rgb((Color.red(accent) + 255) / 2, (Color.green(accent) + 255) / 2, (Color.blue(accent) + 255) / 2), accent)
      b.elevation = px(6).toFloat()
    }
    if (look == Look.PLAIN || look == Look.ON) shape.setStroke(px(1), if (look == Look.ON) accent else faded(ink, 0x55))
    val mask = GradientDrawable().apply { cornerRadius = px(16).toFloat(); setColor(Color.WHITE) }
    b.background = RippleDrawable(ColorStateList.valueOf(faded(ink, 0x40)), shape, mask)
    b.setTextColor(when (look) { Look.MAIN -> onAccent; Look.ON -> accent; Look.QUIET -> muted; Look.PLAIN -> ink })
  }

  private fun start() {
    val formats = BarcodeScannerOptions.Builder()
    if (qr) formats.setBarcodeFormats(Barcode.FORMAT_QR_CODE)
    else formats.setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E)
    if (!qr) formats.setZoomSuggestionOptions(ZoomSuggestionOptions.Builder { ratio ->
      val zoom = camera.zoomState.value
      if (zoom != null) camera.setZoomRatio(ratio.coerceIn(zoom.minZoomRatio, zoom.maxZoomRatio))
      zoom != null
    }.setMaxSupportedZoomRatio(4f).build())
    camera = LifecycleCameraController(this)
    camera.isPinchToZoomEnabled = true
    scanner = BarcodeScanning.getClient(formats.build())
    camera.setEnabledUseCases(CameraController.IMAGE_CAPTURE or CameraController.IMAGE_ANALYSIS)
    camera.setImageAnalysisResolutionSelector(ResolutionSelector.Builder().setResolutionStrategy(
      ResolutionStrategy(Size(1280, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build())
    camera.setImageAnalysisAnalyzer(worker, ImageAnalysis.Analyzer { frame -> look(frame) })
    camera.bindToLifecycle(this)
    view.controller = camera
  }

  private fun look(frame: ImageProxy) {
    val image = frame.image
    if (done || image == null) { frame.close(); return }
    synchronized(lock) {
      if (destroyed) { frame.close(); return }
      busy++
    }
    try {
      scanner.process(InputImage.fromMediaImage(image, frame.imageInfo.rotationDegrees))
        .addOnSuccessListener { found ->
          val code = found.firstNotNullOfOrNull { it.rawValue }
          if (done) return@addOnSuccessListener
          if (code == null) { if (++misses >= 3) hits = 0; return@addOnSuccessListener }
          misses = 0
          if (qr) { if (code.startsWith("VOLTLOG1:") || code.startsWith("VOLTLOG2:") || code.startsWith("OCF2:")) { done = true; tick(); reply(code, null) } }
          else if (validBarcode(code)) {
            hits = if (code == seen) hits + 1 else 1
            seen = code
            if (hits >= 3) {
              if (haul) queue(code) else { done = true; tick(); snap(code) }
            }
          }
        }
        .addOnCompleteListener { finished(frame) }
    } catch (e: Exception) { finished(frame) }
  }

  private fun tick() {
    guide?.flash()
    // Mirrored by Bridge.look(), so this never waits for the database thread.
    val prefs = getSharedPreferences("w", 0)
    if (prefs.getBoolean("haptic", true)) Feedback.buzz(this, "nav", prefs.getBoolean("strong", false))
  }

  /* A can counts again only after it has been out of view for 1.5 s. */
  private fun queue(code: String) {
    val now = SystemClock.elapsedRealtime()
    val last = lastSeen.put(code, now)
    if (last != null && now - last < 1500) return
    order.add(code)
    tick()
    showQueue()
  }

  private fun showQueue() { haulText?.text = getString(R.string.queued, order.size) }

  private fun sendBatch() {
    done = true
    val items = JSONArray()
    for ((code, n) in order.groupingBy { it }.eachCount()) items.put(JSONObject().put("code", code).put("count", n))
    if (order.isNotEmpty()) setResult(RESULT_OK, Intent().putExtra("batch", items.toString()))
    finish()
  }

  private fun leave() {
    if (order.isEmpty()) finish()
    else {
      val style = if (light) android.R.style.Theme_Material_Light_Dialog_Alert else android.R.style.Theme_Material_Dialog_Alert
      val dialog = AlertDialog.Builder(this, style).setMessage(R.string.discard_haul)
        .setPositiveButton(R.string.discard) { _, _ -> finish() }.setNegativeButton(R.string.cancel, null).show()
      dialog.window?.setBackgroundDrawable(GradientDrawable().apply { setColor(card); cornerRadius = px(24).toFloat() })
      dialog.findViewById<TextView>(android.R.id.message)?.setTextColor(ink)
      for (which in intArrayOf(AlertDialog.BUTTON_POSITIVE, AlertDialog.BUTTON_NEGATIVE)) dialog.getButton(which).setTextColor(accent)
    }
  }

  private fun finished(frame: ImageProxy) {
    frame.close()
    synchronized(lock) { if (--busy == 0 && destroyed) scanner.close() }
  }

  private fun snap(code: String) {
    val f = File(filesDir, "${System.currentTimeMillis()}.jpg")
    fun failed() {
      if (code.isNotEmpty()) reply(code, null)
      else { done = false; Toast.makeText(this, getString(R.string.photo_failed), Toast.LENGTH_SHORT).show() }
    }
    // Throws if the button is tapped before the camera has finished starting.
    try {
      camera.takePicture(ImageCapture.OutputFileOptions.Builder(f).build(), ContextCompat.getMainExecutor(this), object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(results: ImageCapture.OutputFileResults) = reply(code, f.path)
        override fun onError(e: ImageCaptureException) = failed()
      })
    } catch (e: IllegalStateException) { failed() }
  }

  private fun reply(code: String, photo: String?) {
    setResult(RESULT_OK, Intent().putExtra("code", code).putExtra("photo", photo).putExtra("aspect", if (view.height > 0) view.width.toFloat() / view.height else 0f))
    finish()
  }

  override fun onDestroy() {
    super.onDestroy()
    done = true
    if (::camera.isInitialized) { camera.clearImageAnalysisAnalyzer(); camera.unbind() }
    worker.shutdown()
    synchronized(lock) {
      destroyed = true
      if (busy == 0 && ::scanner.isInitialized) scanner.close()
    }
  }
}

/* Dims everything outside a can-shaped window. Touches pass through for tap-to-focus. */
private class Guide(c: Context, accent: Int) : View(c) {
  private val thin = 5 * c.resources.displayMetrics.density
  fun flash() {
    line.strokeWidth = thin * 2; invalidate()
    postDelayed({ line.strokeWidth = thin; invalidate() }, 180)
  }
  private val dim = Paint().apply { color = 0x88000000.toInt() }
  private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent; style = Paint.Style.STROKE; strokeWidth = thin }
  override fun onDraw(canvas: Canvas) {
    val box = RectF(width * 0.2f, height * 0.125f, width * 0.8f, height * 0.875f)
    val round = width * 0.09f
    val outside = Path().apply {
      fillType = Path.FillType.EVEN_ODD
      addRect(0f, 0f, width.toFloat(), height.toFloat(), Path.Direction.CW)
      addRoundRect(box, round, round, Path.Direction.CW)
    }
    canvas.drawPath(outside, dim)
    // thick rounded corners instead of a full outline
    val arm = round * 0.9f
    line.strokeCap = Paint.Cap.ROUND
    for ((x, dx) in listOf(box.left to 1f, box.right to -1f)) for ((y, dy) in listOf(box.top to 1f, box.bottom to -1f)) {
      val corner = Path().apply {
        moveTo(x, y + dy * (round + arm))
        lineTo(x, y + dy * round)
        quadTo(x, y, x + dx * round, y)
        lineTo(x + dx * (round + arm), y)
      }
      canvas.drawPath(corner, line)
    }
  }
}
