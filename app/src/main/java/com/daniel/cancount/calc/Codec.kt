package com.daniel.cancount.calc

import java.io.ByteArrayOutputStream
import java.util.Base64
import java.util.zip.Deflater
import java.util.zip.Inflater

private const val MAX_BYTES = 64 * 1024

/** Deflate + URL-safe Base64, or "" when the text is too large. */
fun compressText(text: String): String {
  val input = text.toByteArray()
  if (input.size > MAX_BYTES) return ""
  val z = Deflater(Deflater.BEST_COMPRESSION)
  try {
    z.setInput(input); z.finish()
    val out = ByteArrayOutputStream(); val buf = ByteArray(1024)
    while (!z.finished()) out.write(buf, 0, z.deflate(buf))
    return Base64.getUrlEncoder().withoutPadding().encodeToString(out.toByteArray())
  } finally { z.end() }
}

/** "" for malformed, truncated or oversized input. */
fun decompressText(payload: String): String {
  val z = Inflater()
  return try {
    z.setInput(Base64.getUrlDecoder().decode(payload))
    val out = ByteArrayOutputStream(); val buf = ByteArray(1024)
    while (!z.finished()) {
      val n = z.inflate(buf)
      if ((n == 0 && !z.finished()) || out.size() + n > MAX_BYTES) return ""
      out.write(buf, 0, n)
    }
    out.toString("UTF-8")
  } catch (e: Exception) { "" } finally { z.end() }
}
