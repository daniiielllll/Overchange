import java.net.URI
import java.security.MessageDigest
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.android)
  alias(libs.plugins.ksp)
}

// Paste the SHA-256 of a model file you trust (see the build log). Blank = not verified.
val modelSha256 = "bbbb4c51a55a53905af1daec995ca1aae355046f8839bb8c9f5ce9271394bc40"
fun sha256(f: File) = MessageDigest.getInstance("SHA-256").digest(f.readBytes()).joinToString("") { "%02x".format(it) }

val fetchModel = tasks.register("fetchModel") {
  val model = file("src/main/assets/embed.tflite")
  val url = "https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite"
  inputs.property("url", url)
  inputs.property("sha256", modelSha256)
  outputs.file(model)
  doLast {
    fun trusted(f: File) = f.length() > 1_000_000 && (modelSha256.isEmpty() || sha256(f) == modelSha256)
    if (trusted(model)) {
      if (modelSha256.isEmpty()) logger.warn("embed.tflite is NOT verified. SHA-256: ${sha256(model)}")
      return@doLast
    }
    model.parentFile.mkdirs()
    val tmp = model.resolveSibling("embed.tflite.tmp")
    URI(url).toURL().openStream().use { i -> tmp.outputStream().use { i.copyTo(it) } }
    check(trusted(tmp)) { "Model download is incomplete or its SHA-256 does not match" }
    if (modelSha256.isEmpty()) logger.warn("embed.tflite is NOT verified. SHA-256: ${sha256(tmp)}")
    model.delete()
    check(tmp.renameTo(model)) { "Could not save the model" }
  }
}
tasks.named("preBuild") { dependsOn(fetchModel) }

android {
  namespace = "com.daniel.cancount"
  compileSdk = 35
  defaultConfig {
    applicationId = "com.daniel.cancount"
    minSdk = 28
    targetSdk = 35
    versionCode = 37
    versionName = "5.8"
  }
  signingConfigs {
    getByName("debug") {
      storeFile = file("debug.p12"); storeType = "pkcs12"; storePassword = "android"; keyAlias = "key"; keyPassword = "android"
    }
    System.getenv("RELEASE_KEYSTORE")?.let { path ->
      create("release") {
        storeFile = file(path); storeType = "pkcs12"
        storePassword = System.getenv("RELEASE_STORE_PASSWORD")
        keyAlias = System.getenv("RELEASE_KEY_ALIAS")
        keyPassword = System.getenv("RELEASE_STORE_PASSWORD")
      }
    }
  }
  buildTypes {
    getByName("release") { signingConfig = signingConfigs.findByName("release") }
  }
  androidResources { noCompress += "tflite" }
  compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}

kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_17) } }
ksp { arg("room.schemaLocation", "$projectDir/schemas") }

dependencies {
  implementation(libs.work)
  testImplementation(libs.junit)
  testImplementation("org.json:json:20240303") // the Android one is only a stub in unit tests
  implementation(libs.activity)
  implementation(libs.core)
  implementation(libs.camera.camera2)
  implementation(libs.camera.lifecycle)
  implementation(libs.camera.view)
  implementation(libs.room.runtime)
  ksp(libs.room.compiler)
  implementation(libs.mediapipe.vision)
  implementation(libs.mlkit.text)
  implementation(libs.mlkit.barcode)
  implementation(libs.zxing)
}
