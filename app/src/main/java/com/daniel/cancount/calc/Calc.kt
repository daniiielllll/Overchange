/* Pure functions, no Android imports. */
package com.daniel.cancount.calc

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

const val STACK_WINDOW = 2 * 60 * 60 * 1000L

/** The calendar day a drink belongs to, fixed at the moment it is logged. */
fun dayKey(t: Long, zone: ZoneId = ZoneId.systemDefault()): String = Instant.ofEpochMilli(t).atZone(zone).toLocalDate().toString()

fun weekDays(today: LocalDate): List<String> = (0L..6L).map { today.with(DayOfWeek.MONDAY).plusDays(it).toString() }

fun nextMidnight(now: Long, zone: ZoneId = ZoneId.systemDefault()): Long =
  Instant.ofEpochMilli(now).atZone(zone).toLocalDate().plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()

fun amount(x: Double): String = if (x == Math.floor(x)) x.toLong().toString() else x.toString()

/** A short metallic pop followed by fizz, as 16-bit mono PCM. */
fun popFizz(rate: Int = 22050): ShortArray {
  val noise = java.util.Random(7)
  var last = 0.0
  return ShortArray(rate * 35 / 100) { i ->
    val s = i.toDouble() / rate
    val ring = (sin(2 * PI * 2100 * s) + .6 * sin(2 * PI * 3350 * s)) * exp(-s * 55)
    val white = noise.nextDouble() * 2 - 1
    val hiss = (white - last) * .5; last = white  // high-passed noise
    val fizz = hiss * exp(-s * 9) * minOf(1.0, s / .03)
    ((ring * .35 + fizz * .3).coerceIn(-1.0, 1.0) * 22000).toInt().toShort()
  }
}
