package com.daniel.cancount

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Bundle
import android.util.Size
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import android.view.Gravity
import android.widget.Button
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
import androidx.core.view.WindowInsetsCompat
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.io.File
import java.util.concurrent.Executors

/* Live CameraX preview. Mode "can": barcode or a label snapshot. Mode "qr": a friend's Voltlog code. */
class ScanActivity : ComponentActivity() {
  private val worker = Executors.newSingleThreadExecutor()
  private lateinit var camera: LifecycleCameraController
  private lateinit var scanner: BarcodeScanner
  private var seen = ""
  private var hits = 0
  private var torch = false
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

  override fun onCreate(b: Bundle?) {
    super.onCreate(b)
    view = PreviewView(this)
    val dp = resources.displayMetrics.density
    val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK); addView(view) }
    val bar = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding((16 * dp).toInt(), (12 * dp).toInt(), (16 * dp).toInt(), (12 * dp).toInt()); setBackgroundColor(getColor(R.color.volt_scrim)) }
    bar.addView(TextView(this).apply { text = getString(if (qr) R.string.scan_friend else R.string.scan_can); setTextColor(getColor(R.color.volt_neon)); textSize = 17f; gravity = Gravity.CENTER })
    if (!qr) bar.addView(Button(this).apply { text = getString(R.string.snap_label); setOnClickListener { if (!done && ::camera.isInitialized) { done = true; snap("") } } })
    if (!qr) bar.addView(Button(this).apply { text = getString(R.string.torch_off); setOnClickListener { if (::camera.isInitialized) { torch = !torch; camera.enableTorch(torch); text = getString(if (torch) R.string.torch_on else R.string.torch_off) } } })
    bar.addView(Button(this).apply { text = getString(R.string.cancel); setOnClickListener { finish() } })
    root.addView(bar, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
    ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
      val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      v.setPadding(i.left, i.top, i.right, i.bottom); insets
    }
    setContentView(root)
    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) start() else permission.launch(Manifest.permission.CAMERA)
  }

  private fun start() {
    val formats = BarcodeScannerOptions.Builder()
    if (qr) formats.setBarcodeFormats(Barcode.FORMAT_QR_CODE)
    else formats.setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E)
    scanner = BarcodeScanning.getClient(formats.build())
    camera = LifecycleCameraController(this)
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
          if (qr) { if (code.startsWith("VOLTLOG1:")) { done = true; reply(code, null) } }
          else {
            hits = if (code == seen) hits + 1 else 1
            seen = code
            if (hits >= 3) { done = true; snap(code) }
          }
        }
        .addOnCompleteListener { finished(frame) }
    } catch (e: Exception) { finished(frame) }
  }

  private fun finished(frame: ImageProxy) {
    frame.close()
    synchronized(lock) { if (--busy == 0 && destroyed) scanner.close() }
  }

  private fun snap(code: String) {
    val f = File(filesDir, "${System.currentTimeMillis()}.jpg")
    camera.takePicture(ImageCapture.OutputFileOptions.Builder(f).build(), ContextCompat.getMainExecutor(this), object : ImageCapture.OnImageSavedCallback {
      override fun onImageSaved(results: ImageCapture.OutputFileResults) = reply(code, f.path)
      override fun onError(e: ImageCaptureException) {
        if (code.isNotEmpty()) reply(code, null)
        else { done = false; Toast.makeText(this@ScanActivity, getString(R.string.photo_failed), Toast.LENGTH_SHORT).show() }
      }
    })
  }

  private fun reply(code: String, photo: String?) {
    setResult(RESULT_OK, Intent().putExtra("code", code).putExtra("photo", photo))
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
