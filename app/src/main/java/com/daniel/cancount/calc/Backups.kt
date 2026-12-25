package com.daniel.cancount.calc

/** Backups to delete: all but the newest [keep], ordered by the timestamp after either prefix. */
fun staleBackups(names: List<String>, prefixes: List<String>, keep: Int = 3): List<String> =
  names.mapNotNull { n -> prefixes.firstOrNull { n.startsWith(it) }?.let { n to n.removePrefix(it) } }
    .sortedByDescending { it.second }.drop(keep).map { it.first }
