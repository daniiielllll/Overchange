package com.daniel.cancount

import com.daniel.cancount.calc.validBarcode
import org.junit.Assert.*
import org.junit.Test

class BarcodeTest {
  @Test fun checkDigits() {
    for (c in listOf("4006381333931", "036000291452", "96385074", "04252614")) assertTrue(c, validBarcode(c))
    for (c in listOf("4006381333932", "036000291453", "96385070", "04252615", "123456", "40063813339A1", "")) assertFalse(c, validBarcode(c))
  }
}
