package com.daniel.cancount.calc

import org.json.JSONArray
import org.json.JSONObject

/** The entry to delete, and the other part of the same can that now carries its cost (or null). */
class UndoPlan(val gone: JSONObject, val heir: JSONObject?)

/* Mirrors removeEntry() in js/recent.js. */
fun planUndo(entries: List<JSONObject>, id: String, now: Long): UndoPlan? {
  if (id.isEmpty()) return null
  val gone = entries.firstOrNull { it.optString("id") == id } ?: return null
  val cost = gone.optDouble("cost", 0.0)
  val heir = if (cost > 0) entries.firstOrNull {
    it !== gone && it.optInt("finish") == 1 && it.optString("canInstanceId") == gone.optString("canInstanceId")
  } else null
  heir?.apply { put("cost", cost); put("updatedAt", now); remove("finish") }
  return UndoPlan(gone, heir)
}

/* Mirrors bury() in js/schema.js: keeps the deleted entry, without its photo. */
fun bury(tombstones: JSONArray, gone: JSONObject, now: Long): JSONArray {
  val out = JSONArray()
  for (i in 0 until tombstones.length()) {
    val old = tombstones.optJSONObject(i) ?: continue
    if (old.optString("id") != gone.optString("id")) out.put(old)
  }
  return out.put(JSONObject(gone.toString()).put("photo", "").put("deletedAt", now))
}
