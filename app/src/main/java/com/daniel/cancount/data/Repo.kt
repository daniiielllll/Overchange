package com.daniel.cancount.data

import android.content.Context
import androidx.room.Room
import com.daniel.cancount.calc.STACK_WINDOW
import com.daniel.cancount.calc.dayKey
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.util.concurrent.Callable
import java.util.concurrent.Executors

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
    for (i in 0 until items.length()) insert(d.dao(), items.getJSONObject(i), items.getJSONObject(i).getLong("t"))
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
      .put("ml", drink.optDouble("each", 0.0)).put("mg", drink.optDouble("per", 0.0)).put("cost", drink.optDouble("price", 0.0)).put("d", dayKey(at))
    while (dao.add(row(e.put("t", t))) == -1L) t++
    return t
  }

  fun load(c: Context): String = io.submit(Callable {
    val dao = open(c).dao()
    val log = JSONArray()
    for (r in dao.drinks()) try { log.put(JSONObject(r.body)) } catch (e: Exception) {}
    val meta = JSONObject()
    for (m in dao.meta()) if (!m.name.startsWith("_")) meta.put(m.name, m.value)
    JSONObject().put("migrated", dao.value("_migrated") != null).put("log", log).put("meta", meta).toString()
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

  /* The calls below must run on io. */
  fun look(c: Context): JSONObject {
    val text = open(c).dao().value("_look") ?: c.getSharedPreferences("w", 0).getString("json", "{}")!!
    return try { JSONTokener(text).nextValue() as JSONObject } catch (e: Exception) { JSONObject() }
  }
  fun setLook(c: Context, json: String) = open(c).dao().set(MetaRow("_look", json))
  fun totals(c: Context, days: List<String>) = open(c).dao().totals(days).associateBy { it.day }

  class Logged(val name: String, val stacked: Boolean)
  fun logSlot(c: Context, slot: Int): Logged? {
    val drink = look(c).optJSONArray("top")?.optJSONObject(slot) ?: return null
    val dao = open(c).dao()
    val now = System.currentTimeMillis()
    val stacked = drink.optDouble("per", 0.0) > 0 && dao.near(now, STACK_WINDOW) > 0
    insert(dao, drink, now)
    revision++
    onExternalChange?.invoke()
    return Logged("${drink.optString("brand")} ${drink.optString("flavour")}", stacked)
  }
}
