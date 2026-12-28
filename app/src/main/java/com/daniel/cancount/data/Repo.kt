package com.daniel.cancount.data

import android.content.Context
import androidx.room.Room
import com.daniel.cancount.calc.bury
import com.daniel.cancount.calc.dayKey
import com.daniel.cancount.calc.planUndo
import com.daniel.cancount.calc.starterFill
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.Executors

/** A drink logged from outside the app: its name and the UUID of that one log entry. */
data class Logged(val name: String, val id: String)

/* The only door to the database. Everything runs on one background thread, in order. */
object Repo {
  val io = Executors.newSingleThreadExecutor()
  /** Bumped when a widget or tile adds a drink, so an open app knows to reload. */
  @Volatile var revision = 0
    private set
  @Volatile var onExternalChange: (() -> Unit)? = null
  private var db: VoltDb? = null

  private fun open(c: Context): VoltDb = db ?: Room.databaseBuilder(c.applicationContext, VoltDb::class.java, "voltlog.db").build()
    .also { db = it; importQueue(c, it) }

  /* Version 3.2 held widget taps in preferences; move any still waiting. */
  private fun importQueue(c: Context, d: VoltDb) {
    val prefs = c.getSharedPreferences("q", 0)
    val items = try { JSONArray(prefs.getString("items", "[]")) } catch (e: Exception) { return }
    for (i in 0 until items.length()) {
      val item = items.optJSONObject(i) ?: continue
      // Only bad data is skipped; a database error still leaves the queue for next time.
      try { insert(d.dao(), item, item.getLong("t")) } catch (e: JSONException) {}
    }
    prefs.edit().remove("items").apply()
  }

  private fun row(e: JSONObject): DrinkRow {
    val t = e.getLong("t")
    return DrinkRow(t, e.optString("d").ifEmpty { dayKey(t) }, e.optDouble("mg", 0.0), e.optDouble("ml", 0.0), e.optDouble("cans", 0.0), e.toString())
  }

  /** Adds a full can built from a go-to template and returns the stored time. */
  private fun insert(dao: DrinkDao, drink: JSONObject, at: Long): Long {
    var t = at
    val e = JSONObject(drink.toString()).put("pw", 0).put("part", 1).put("count", 1).put("cans", 1)
      .put("ml", drink.optDouble("each", 0.0)).put("mg", drink.optDouble("per", 0.0)).put("cost", drink.optDouble("price", 0.0)).put("d", dayKey(at)).put("nutritionSource", "quick_log")
    while (dao.add(row(e.put("t", t))) == -1L) t++
    return t
  }

  fun load(c: Context): String = io.submit(Callable {
    val dao = open(c).dao()
    val log = JSONArray()
    var unreadable = 0
    for (r in dao.drinks()) {
      val e = try { JSONObject(r.body).takeIf { it.optLong("t") == r.t } } catch (x: JSONException) { null }
      if (e != null) log.put(e) else { unreadable++; dao.neutralize(r.t) }
    }
    val meta = JSONObject()
    for (m in dao.meta()) if (!m.name.startsWith("_")) meta.put(m.name, m.value)
    JSONObject().put("migrated", dao.value("_migrated") != null).put("log", log).put("meta", meta).put("unreadable", unreadable).toString()
  }).get()

  /** ops = {put:[drink], del:[time], meta:{name: json}, drop:[name], migrated}. Applied as one transaction. */
  fun save(c: Context, ops: String, done: (Boolean) -> Unit) = io.execute {
    done(try {
      val d = open(c); val o = JSONObject(ops)
      d.runInTransaction {
        val dao = d.dao()
        o.optJSONArray("del")?.let { a -> (0 until a.length()).map { a.getLong(it) }.chunked(900).forEach(dao::delete) }
        o.optJSONArray("put")?.let { a -> dao.put((0 until a.length()).map { row(a.getJSONObject(it)) }) }
        o.optJSONObject("meta")?.let { m -> for (k in m.keys()) dao.set(MetaRow(k, m.getString(k))) }
        o.optJSONArray("drop")?.let { a -> for (i in 0 until a.length()) dao.drop(a.getString(i)) }
        if (o.optBoolean("migrated")) dao.set(MetaRow("_migrated", "1"))
      }
      true
    } catch (e: Exception) { false })
  }

  fun knownCodes(c: Context): Set<String> = io.submit(Callable {
    try { JSONObject(open(c).dao().value("codes") ?: "{}").keys().asSequence().toSet() } catch (e: Exception) { emptySet<String>() }
  }).get()

  fun lastExternal(c: Context): String = io.submit(Callable { open(c).dao().value("_lastExternal") ?: "" }).get()

  private fun forget(dao: DrinkDao, t: Long) {
    val last = dao.value("_lastExternal") ?: return
    val stored = try { JSONObject(last).optLong("t") } catch (e: JSONException) { t }
    if (stored == t) dao.drop("_lastExternal")
  }
  fun clearLastExternal(c: Context, t: Long) = io.execute { try { forget(open(c).dao(), t) } catch (e: Exception) {} }
  fun undoExternal(c: Context, t: Long) {
    io.submit(Callable {
      val dao = open(c).dao()
      dao.delete(listOf(t))
      forget(dao, t)
      revision++
    }).get()
  }

  /** The same shape as the page's state. Must run on io. */
  fun exportStateJson(c: Context): String {
    val dao = open(c).dao()
    val state = JSONObject()
    for (m in dao.meta()) if (!m.name.startsWith("_")) try { state.put(m.name, JSONTokener(m.value).nextValue()) } catch (e: Exception) {}
    val log = JSONArray()
    for (r in dao.drinks()) try { log.put(JSONObject(r.body)) } catch (e: Exception) {}
    state.optJSONArray("friends")?.let { all ->
      state.put("friends", JSONArray((0 until all.length()).mapNotNull { all.optJSONObject(it) }.filter { !it.optString("friendId").startsWith("cloud-") }))
    }
    return state.put("log", log).toString()
  }

  /* The calls below must run on io. */
  fun look(c: Context): JSONObject {
    val text = open(c).dao().value("_look") ?: c.getSharedPreferences("w", 0).getString("json", "{}")!!
    return try { JSONTokener(text).nextValue() as JSONObject } catch (e: Exception) { JSONObject() }
  }
  fun setLook(c: Context, json: String) = open(c).dao().set(MetaRow("_look", json))
  fun totals(c: Context, days: List<String>) = open(c).dao().totals(days).associateBy { it.day }

  /** The three one-tap drinks: most used first, then starters. */
  fun slots(look: JSONObject): List<JSONObject> {
    val top = look.optJSONArray("top")
    val own = (0 until (top?.length() ?: 0)).mapNotNull { top?.optJSONObject(it) }.take(3)
    return own + starterFill(own.map { it.optString("brand") to it.optString("flavour") })
      .map { JSONObject().put("brand", it.brand).put("flavour", it.flavour).put("each", it.each).put("per", it.per).put("price", 0) }
  }

  /** The newest drink that is not a pre-workout. Must run on io. */
  fun lastDrink(c: Context): JSONObject? = open(c).dao().drinks()
    .sortedByDescending { it.t }
    .firstNotNullOfOrNull { r -> try { JSONObject(r.body).takeIf { it.optInt("pw") == 0 } } catch (e: JSONException) { null } }

  /** Copies the last drink, partial amount included. The copy gets its own UUID, so it can be undone exactly. */
  fun logLast(c: Context): Logged? {
    val e = lastDrink(c) ?: return null
    val dao = open(c).dao()
    var t = System.currentTimeMillis()
    // a repeat is a new can: the page assigns it its own identity
    for (k in listOf("photo", "id", "createdAt", "updatedAt", "canInstanceId", "deletedAt")) e.remove(k)
    // a repeated "Finish can" part is a new can, so it costs money again
    if (e.remove("finish") != null) e.put("cost", e.optDouble("price", 0.0))
    e.put("d", dayKey(t))
    val id = UUID.randomUUID().toString()
    e.put("id", id).put("canInstanceId", id).put("createdAt", t).put("updatedAt", t)
    while (dao.add(row(e.put("t", t))) == -1L) t++
    val name = "${e.optString("brand")} ${e.optString("flavour")}"
    dao.set(MetaRow("_lastExternal", JSONObject().put("t", t).put("name", name).toString()))
    revision++
    onExternalChange?.invoke()
    return Logged(name, id)
  }

  /**
   * Removes the one entry with this UUID and records the deletion the same way the page does,
   * so a later backup merge does not bring it back. False when it is already gone. Must run on io.
   */
  fun undoLog(c: Context, id: String): Boolean {
    val d = open(c); val dao = d.dao()
    val entries = dao.drinks().mapNotNull { r -> try { JSONObject(r.body) } catch (e: JSONException) { null } }
    val now = System.currentTimeMillis()
    val plan = planUndo(entries, id, now) ?: return false
    d.runInTransaction {
      val t = plan.gone.getLong("t")
      dao.delete(listOf(t))
      plan.heir?.let { dao.put(listOf(row(it))) }
      val old = try { JSONArray(dao.value("tombstones") ?: "[]") } catch (e: JSONException) { null }
      // Unreadable text is left alone rather than replaced.
      if (old != null) dao.set(MetaRow("tombstones", bury(old, plan.gone, now).toString()))
      forget(dao, t)
    }
    revision++
    onExternalChange?.invoke()
    return true
  }

  /** True if a drink with about the same caffeine is logged within 30 minutes. Must run on io. */
  fun alreadyLogged(c: Context, mg: Double, at: Long): Boolean = open(c).dao().drinks().any { r ->
    val e = try { JSONObject(r.body) } catch (x: JSONException) { return@any false }
    Math.abs(r.t - at) <= 30 * 60_000L && Math.abs(e.optDouble("mg", 0.0) - mg) <= 5
  }

  /** A drink confirmed from Health Connect. Must run on io. */
  fun logHealth(c: Context, name: String, mg: Double, at: Long) {
    insert(open(c).dao(), JSONObject().put("brand", name).put("flavour", "").put("each", 0).put("per", mg), at)
    revision++
    onExternalChange?.invoke()
  }

  /** Returns the logged drink's name. */
  fun logSlot(c: Context, slot: Int): String? {
    val drink = slots(look(c)).getOrNull(slot) ?: return null
    val dao = open(c).dao()
    val now = System.currentTimeMillis()
    val t = insert(dao, drink, now)
    val name = "${drink.optString("brand")} ${drink.optString("flavour")}"
    dao.set(MetaRow("_lastExternal", JSONObject().put("t", t).put("name", name).toString()))
    revision++
    onExternalChange?.invoke()
    return name
  }
}
