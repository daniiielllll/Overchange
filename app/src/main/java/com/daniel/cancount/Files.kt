/* Backup files: a ZIP with photos; older base64 JSON still imports. */
package com.daniel.cancount

import android.content.Context
import android.net.Uri
import android.util.Base64
import com.daniel.cancount.calc.verifyZip
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

fun writeText(c: Context, to: Uri, text: String) = c.contentResolver.openOutputStream(to, "wt")!!.use { it.write(text.toByteArray()) }

private const val MAX_ENTRIES = 5000
private const val MAX_TOTAL = 500L * 1024 * 1024

/** ZIP with state.json, photos/ and refs/. Streams one file at a time. Returns the names written. */
fun writeBackup(c: Context, to: Uri, state: String): Set<String> {
  val done = HashSet<String>()
  val d = JSONObject(state)
  ZipOutputStream(c.contentResolver.openOutputStream(to, "wt")!!.buffered()).use { zip ->
    zip.putNextEntry(ZipEntry("state.json")); zip.write(state.toByteArray()); zip.closeEntry()
    fun add(folder: String, uri: String) {
      val f = File(Uri.parse(uri).path ?: return)
      if (!f.isFile || !done.add("$folder/${f.name}")) return
      zip.putNextEntry(ZipEntry("$folder/${f.name}")); f.inputStream().use { it.copyTo(zip) }; zip.closeEntry()
    }
    val log = d.getJSONArray("log")
    for (i in 0 until log.length()) add("photos", log.getJSONObject(i).optString("photo"))
    d.optJSONObject("seenMeta")?.let { m -> for (k in m.keys()) add("refs", m.optJSONObject(k)?.optString("ref") ?: "") }
  }
  return done + "state.json"
}

/** Opens a written backup again from a local copy, which also checks the ZIP's central directory. */
fun verifyBackupAt(c: Context, from: Uri, expected: Set<String>): Int {
  val copy = File.createTempFile("verify", ".zip", c.cacheDir)
  try {
    requireNotNull(c.contentResolver.openInputStream(from)) { "Could not reopen the backup" }
      .use { input -> copy.outputStream().use { input.copyTo(it) } }
    return verifyZip(copy, expected)
  } finally { copy.delete() }
}

/* Files are extracted flat under new names, so nothing is overwritten before the user taps Replace.
   If they cancel, Bridge.clean() removes them after a day. */
private fun readZip(c: Context, input: InputStream): String {
  val made = mutableListOf<File>()
  try {
    return extract(c, input, made)
  } catch (e: Throwable) {
    made.forEach { it.delete() }
    throw e
  }
}

private fun extract(c: Context, input: InputStream, made: MutableList<File>): String {
  val root = c.filesDir.canonicalPath + File.separator
  val prefix = "r${System.currentTimeMillis()}_"
  val names = HashMap<String, String>()
  var state = ""; var count = 0; var total = 0L
  ZipInputStream(input).use { zip ->
    while (true) {
      val e = zip.nextEntry ?: break
      require(++count <= MAX_ENTRIES)
      val name = File(e.name).name
      if (e.isDirectory || (e.name != "state.json" && !name.endsWith(".jpg"))) continue
      val out = if (e.name == "state.json") ByteArrayOutputStream() else null
      // Drop earlier import prefixes so names do not grow with every backup and restore.
      var file = File(c.filesDir, prefix + name.replace(Regex("^(r\\d+_)+"), ""))
      if (file.exists()) file = File(c.filesDir, "$prefix${count}_$name")
      require(out != null || file.canonicalPath.startsWith(root))
      if (out == null) made.add(file)
      (out ?: file.outputStream()).use { o ->
        val buf = ByteArray(8192)
        while (true) {
          val n = zip.read(buf); if (n < 0) break
          total += n; require(total <= MAX_TOTAL && (out == null || out.size() < 20_000_000))
          o.write(buf, 0, n)
        }
      }
      if (out != null) state = out.toString("UTF-8") else names[name] = Uri.fromFile(file).toString()
    }
  }
  val d = JSONObject(state) // throws when state.json is missing or broken
  val log = d.getJSONArray("log")
  fun move(o: JSONObject, key: String) {
    val old = o.optString(key)
    if (old.isNotEmpty()) o.put(key, names[File(Uri.parse(old).path ?: "").name] ?: "")
  }
  for (i in 0 until log.length()) move(log.getJSONObject(i), "photo")
  d.optJSONObject("seenMeta")?.let { m -> for (k in m.keys()) m.optJSONObject(k)?.let { move(it, "ref") } }
  return d.toString()
}

/** Returns the page function to call ("restore" for JSON, "importCsv" otherwise) and its argument. */
fun readBackup(c: Context, from: Uri): Pair<String, String> {
  val input = c.contentResolver.openInputStream(from)!!.buffered()
  input.mark(4)
  val head = ByteArray(4)
  val zipped = input.read(head) == 4 && head.contentEquals(byteArrayOf(0x50, 0x4B, 0x03, 0x04))
  input.reset()
  if (zipped) return "restore" to readZip(c, input)
  val raw = input.use { it.reader().readText() }.removePrefix("\uFEFF")
  if (!raw.trimStart().startsWith("{")) return "importCsv" to raw
  val d = JSONObject(raw); val log = d.getJSONArray("log")
  val made = mutableListOf<File>()
  try {
  for (i in 0 until log.length()) {
    val e = log.getJSONObject(i)
    if (!e.has("img")) continue
    val f = File(c.filesDir, "r${e.getLong("t")}_${System.currentTimeMillis()}.jpg")
    made.add(f)
    f.writeBytes(Base64.decode(e.getString("img"), Base64.DEFAULT))
    e.put("photo", Uri.fromFile(f).toString()); e.remove("img")
  }
  } catch (e: Throwable) {
    made.forEach { it.delete() }
    throw e
  }
  return "restore" to d.toString()
}
