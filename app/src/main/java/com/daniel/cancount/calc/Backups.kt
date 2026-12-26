package com.daniel.cancount.calc

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.CRC32
import java.util.zip.ZipFile

/** Backups to delete: all but the newest [keep], ordered by the timestamp after either prefix. */
fun staleBackups(names: List<String>, prefixes: List<String>, keep: Int = 3): List<String> =
  names.mapNotNull { n -> prefixes.firstOrNull { n.startsWith(it) }?.let { n to n.removePrefix(it) } }
    .sortedByDescending { it.second }.drop(keep).map { it.first }

/** The schema v2 check, matching what restore accepts. Returns the number of drinks or throws. */
fun checkState(text: String): Int {
  val log = JSONObject(text).getJSONArray("log")
  for (i in 0 until log.length()) {
    val e = log.getJSONObject(i)
    require(e.opt("brand") is String && e.optDouble("t") > 0 &&
      listOf("mg", "ml", "cans", "cost").all { e.opt(it) is Number } &&
      listOf("flavour", "photo", "id").all { e.isNull(it) || e.opt(it) is String }) { "Drink ${i + 1} is invalid" }
  }
  return log.length()
}

/** Reads every file in the ZIP back, checking CRCs and state.json. Returns the number of drinks or throws. */
fun verifyZip(file: File, expected: Set<String>): Int = ZipFile(file).use { zip ->
  val found = HashSet<String>()
  var state: String? = null
  val buf = ByteArray(8192)
  for (entry in zip.entries()) {
    val crc = CRC32()
    val out = if (entry.name == "state.json") ByteArrayOutputStream() else null
    zip.getInputStream(entry).use {
      while (true) {
        val n = it.read(buf); if (n < 0) break
        crc.update(buf, 0, n); out?.write(buf, 0, n)
      }
    }
    require(crc.value == entry.crc) { "${entry.name} is damaged" }
    found.add(entry.name)
    if (out != null) state = out.toString("UTF-8")
  }
  require(found.containsAll(expected)) { "Files are missing from the ZIP" }
  checkState(requireNotNull(state) { "state.json is missing" })
}

/** Old backups go only after the new one verifies, and never when the new one holds no drinks. */
fun verifyThenPrune(verify: () -> Int, prune: () -> Unit) {
  // a problem while removing old ones must not report a failed backup
  if (verify() > 0) try { prune() } catch (e: Exception) {}
}

private const val DAY = 86_400_000L

/** "failed", "overdue" or "". Android runs periodic work late, so allow a day or a seventh of the interval. */
fun backupWarning(failed: Boolean, days: Long?, since: Long, now: Long): String = when {
  failed -> "failed"
  days != null && now - since > (days + maxOf(1L, days / 7)) * DAY -> "overdue"
  else -> ""
}
