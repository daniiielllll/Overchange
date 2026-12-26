package com.daniel.cancount.calc

data class Preset(val brand: String, val flavour: String, val each: Int, val per: Int)

/** Shown on widgets and tiles until the history can fill all three buttons. */
val STARTERS = listOf(Preset("Red Bull", "Original", 250, 80), Preset("Red Bull", "Tropical", 250, 80), Preset("Hell", "Apple", 250, 80))

/** Starters for the empty slots, skipping cans already shown (brand to flavour). */
fun starterFill(taken: List<Pair<String, String>>, slots: Int = 3): List<Preset> =
  STARTERS.filter { s -> taken.none { it.first.equals(s.brand, true) && it.second.equals(s.flavour, true) } }
    .take((slots - taken.size).coerceAtLeast(0))

/** Stripe colour for a flavour as ARGB, or null for the theme accent. */
fun flavourColor(flavour: String): Int? {
  val f = flavour.lowercase()
  fun any(vararg words: String) = words.any { it in f }
  return when {
    any("tropical", "mango", "pineapple", "peach", "orange") -> 0xFFFFA21F.toInt()  // before "apple"
    any("apple", "lime", "kiwi") -> 0xFF7DE04F.toInt()
    any("watermelon", "melon") -> 0xFFFF6B7D.toInt()
    any("berry", "cassis", "grape") -> 0xFFB06CFF.toInt()
    else -> null
  }
}
