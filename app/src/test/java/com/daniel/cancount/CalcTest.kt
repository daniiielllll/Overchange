package com.daniel.cancount

import com.daniel.cancount.calc.*
import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneOffset

class CalcTest {
  @Test fun helpers() {
    assertEquals("1970-01-01", dayKey(0, ZoneOffset.UTC))
    assertEquals("2026-12-21", weekDays(LocalDate.parse("2026-12-26")).first())
    assertEquals(86_400_000L, nextMidnight(0, ZoneOffset.UTC))
    assertEquals("2", amount(2.0)); assertEquals("0.5", amount(0.5))
    val sound = popFizz()
    assertEquals(7717, sound.size)
    assertTrue(sound.any { it.toInt() != 0 }); assertTrue(sound.all { it in -22000..22000 })
  }
}
