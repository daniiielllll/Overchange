package com.daniel.cancount

import com.daniel.cancount.calc.*
import org.junit.Assert.*
import org.junit.Test
import java.util.Base64
import java.util.zip.DeflaterOutputStream

class CodecTest {
  @Test fun roundTripAndBadInput() {
    val text = "Cireșe Roșii, Körte ".repeat(50)
    assertEquals(text, decompressText(compressText(text)))
    assertEquals("", decompressText("***")); assertEquals("", decompressText("AAAA"))
    val bytes = java.io.ByteArrayOutputStream()
    DeflaterOutputStream(bytes).use { it.write(ByteArray(1_000_000)) }
    assertEquals("", decompressText(Base64.getUrlEncoder().encodeToString(bytes.toByteArray())))
  }
}
