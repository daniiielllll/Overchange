package com.daniel.cancount

import com.daniel.cancount.calc.*
import org.junit.Assert.*
import org.junit.Test

class LookupTest {
  @Test fun cacheExpiresAndRejectsDamage() {
    assertEquals("{}", readCache(packCache("{}", 2000), 1000))
    assertEquals("", readCache(packCache("", 2000), 1000))
    for (bad in listOf(null, "", "x\n{}", "2000", packCache("{}", 1000), packCache("{}", HIT_TTL + 5000))) assertNull(readCache(bad, 1000))
  }
  @Test fun upcAndEanForms() {
    assertEquals(listOf("611269991000", "0611269991000"), barcodeVariants("611269991000"))
    assertEquals(listOf("0611269991000", "611269991000"), barcodeVariants("0611269991000"))
    assertEquals(listOf("90162602"), barcodeVariants("90162602"))
  }
  @Test fun startersFillOnlyEmptySlots() {
    assertEquals(3, starterFill(emptyList()).size)
    assertEquals(listOf("Tropical", "Apple"), starterFill(listOf("red bull" to "original")).map { it.flavour })
    assertTrue(starterFill(List(3) { "A" to "$it" }).isEmpty())
    assertEquals(flavourColor("Mango"), flavourColor("Pineapple"))
    assertNull(flavourColor("Original"))
  }
}
