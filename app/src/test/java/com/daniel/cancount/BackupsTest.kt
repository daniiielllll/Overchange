package com.daniel.cancount

import com.daniel.cancount.calc.staleBackups
import org.junit.Assert.*
import org.junit.Test

class BackupsTest {
  @Test fun keepsNewestThreeAcrossBothNames() {
    val p = listOf("overcharge-auto-", "voltlog-auto-")
    val names = listOf("voltlog-auto-2026-01-01.zip", "overcharge-auto-2026-01-02.zip", "voltlog-auto-2026-01-03.zip",
      "overcharge-auto-2026-01-04.zip", "holiday.zip")
    assertEquals(listOf("voltlog-auto-2026-01-01.zip"), staleBackups(names, p))
    assertEquals(emptyList<String>(), staleBackups(names.drop(2), p))
  }
}
