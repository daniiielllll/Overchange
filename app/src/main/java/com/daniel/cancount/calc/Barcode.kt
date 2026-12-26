package com.daniel.cancount.calc

private fun checksumOk(s: String): Boolean {
  val sum = s.dropLast(1).reversed().mapIndexed { i, c -> (c - '0') * if (i % 2 == 0) 3 else 1 }.sum()
  return (10 - sum % 10) % 10 == s.last() - '0'
}

private fun expandUpcE(s: String): String? {
  if (s[0] != '0' && s[0] != '1') return null
  val d = s.substring(1, 7)
  val body = when (d[5]) {
    '0', '1', '2' -> d.substring(0, 2) + d[5] + "0000" + d.substring(2, 5)
    '3' -> d.substring(0, 3) + "00000" + d.substring(3, 5)
    '4' -> d.substring(0, 4) + "00000" + d[4]
    else -> d.substring(0, 5) + "0000" + d[5]
  }
  return s[0] + body + s[7]
}

/** EAN-13, UPC-A, EAN-8 or UPC-E with a correct check digit. */
fun validBarcode(code: String): Boolean {
  if (!code.all { it in '0'..'9' }) return false
  return when (code.length) {
    12, 13 -> checksumOk(code)
    8 -> checksumOk(code) || expandUpcE(code)?.let(::checksumOk) == true
    else -> false
  }
}

/** UPC-A and its EAN-13 form (leading zero) are the same product. */
fun barcodeVariants(code: String): List<String> = when {
  code.length == 12 -> listOf(code, "0$code")
  code.length == 13 && code.startsWith("0") -> listOf(code, code.drop(1))
  else -> listOf(code)
}
