package com.daniel.cancount

import com.daniel.cancount.calc.*
import org.junit.Assert.*
import org.junit.Test
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class BackupsTest {
  @Test fun keepsNewestThreeAcrossBothNames() {
    val p = listOf("overcharge-auto-", "voltlog-auto-")
    val names = listOf("voltlog-auto-2026-01-01.zip", "overcharge-auto-2026-01-02.zip", "voltlog-auto-2026-01-03.zip",
      "overcharge-auto-2026-01-04.zip", "holiday.zip")
    assertEquals(listOf("voltlog-auto-2026-01-01.zip"), staleBackups(names, p))
    assertEquals(emptyList<String>(), staleBackups(names.drop(2), p))
  }

  private val good = """{"log":[{"t":1,"brand":"A","mg":80,"ml":250,"cans":1,"cost":0}]}"""

  private fun zip(state: String): File = File.createTempFile("backup", ".zip").apply {
    deleteOnExit()
    ZipOutputStream(outputStream()).use { it.putNextEntry(ZipEntry("state.json")); it.write(state.toByteArray()); it.closeEntry() }
  }

  @Test fun goodZipVerifiesAndPrunes() {
    var pruned = false
    verifyThenPrune({ verifyZip(zip(good), setOf("state.json")) }) { pruned = true }
    assertTrue(pruned)
  }

  @Test fun corruptZipNeverPrunes() {
    val truncated = zip(good).apply { writeBytes(readBytes().copyOf(length().toInt() - 10)) }
    val flipped = zip(good).apply { writeBytes(readBytes().also { it[45] = (it[45] + 1).toByte() }) }
    val badJson = zip("{\"log\":[")
    val badEntry = zip("""{"log":[{"t":1,"brand":"A"}]}""")
    for (f in listOf(truncated, flipped, badJson, badEntry)) {
      var pruned = false
      assertThrows(Exception::class.java) { verifyThenPrune({ verifyZip(f, setOf("state.json")) }) { pruned = true } }
      assertFalse(pruned)
    }
    assertThrows(Exception::class.java) { verifyZip(zip(good), setOf("state.json", "photos/1.jpg")) }
  }

  @Test fun emptyHistoryKeepsOldBackups() {
    var pruned = false
    verifyThenPrune({ verifyZip(zip("""{"log":[]}"""), emptySet()) }) { pruned = true }
    assertFalse(pruned)
  }

  @Test fun warnsWhenFailedOrOverdue() {
    val day = 86_400_000L
    assertEquals("failed", backupWarning(true, null, 0, 0))
    assertEquals("", backupWarning(false, 1, 0, 2 * day))
    assertEquals("overdue", backupWarning(false, 1, 0, 2 * day + 1))
    assertEquals("", backupWarning(false, 7, 0, 8 * day))
    assertEquals("overdue", backupWarning(false, 30, 0, 35 * day))
    assertEquals("", backupWarning(false, null, 0, 999 * day))
  }
}
