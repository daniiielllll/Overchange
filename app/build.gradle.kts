import java.net.URI
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.android)
  alias(libs.plugins.ksp)
}

val fetchModel = tasks.register("fetchModel") {
  val model = file("src/main/assets/embed.tflite")
  val url = "https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite"
  inputs.property("url", url)
  outputs.file(model)
  doLast {
    if (model.length() > 1_000_000) return@doLast
    model.parentFile.mkdirs()
    val tmp = model.resolveSibling("embed.tflite.tmp")
    URI(url).toURL().openStream().use { i -> tmp.outputStream().use { i.copyTo(it) } }
    check(tmp.length() > 1_000_000) { "Model download is incomplete" }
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
    versionCode = 36
    versionName = "5.6"
  }
  signingConfigs {
    getByName("debug") {
      storeFile = file("debug.p12"); storeType = "pkcs12"; storePassword = "android"; keyAlias = "key"; keyPassword = "android"
    }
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
