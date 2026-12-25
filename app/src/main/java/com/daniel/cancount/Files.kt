/* Backup files: photos travel inside the JSON as base64. */
package com.daniel.cancount

import android.content.Context
import android.net.Uri
import android.util.Base64
import org.json.JSONObject
import java.io.File

fun writeText(c: Context, to: Uri, text: String) = c.contentResolver.openOutputStream(to, "wt")!!.use { it.write(text.toByteArray()) }

fun writeBackup(c: Context, to: Uri, state: String) {
  val d = JSONObject(state); val log = d.getJSONArray("log")
  for (i in 0 until log.length()) {
    val e = log.getJSONObject(i)
    val f = File(Uri.parse(e.optString("photo")).path ?: "")
    if (f.isFile) e.put("img", Base64.encodeToString(f.readBytes(), Base64.NO_WRAP))
  }
  writeText(c, to, d.toString())
}

/** Returns the page function to call ("restore" for JSON, "importCsv" otherwise) and its argument. */
fun readBackup(c: Context, from: Uri): Pair<String, String> {
  val raw = c.contentResolver.openInputStream(from)!!.use { it.reader().readText() }.removePrefix("\uFEFF")
  if (!raw.trimStart().startsWith("{")) return "importCsv" to raw
  val d = JSONObject(raw); val log = d.getJSONArray("log")
  for (i in 0 until log.length()) {
    val e = log.getJSONObject(i)
    if (!e.has("img")) continue
    val f = File(c.filesDir, "r${e.getLong("t")}_${System.currentTimeMillis()}.jpg")
    f.writeBytes(Base64.decode(e.getString("img"), Base64.DEFAULT))
    e.put("photo", Uri.fromFile(f).toString()); e.remove("img")
  }
  return "restore" to d.toString()
}
