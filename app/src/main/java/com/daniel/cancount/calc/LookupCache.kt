package com.daniel.cancount.calc

/* Short-lived memory of Open Food Facts answers. An empty body records a miss. */
const val HIT_TTL = 7 * 86_400_000L
const val MISS_TTL = 86_400_000L
const val ERROR_TTL = 120_000L

fun packCache(body: String, until: Long): String = "$until\n$body"

/** The cached body ("" for a miss), or null when absent, expired or damaged. */
fun readCache(entry: String?, now: Long): String? {
  val cut = entry?.indexOf('\n') ?: return null
  val until = entry.substring(0, maxOf(0, cut)).toLongOrNull() ?: return null
  // The upper bound drops entries written while the clock was wrong.
  return if (until > now && until - now <= HIT_TTL) entry.substring(cut + 1) else null
}
