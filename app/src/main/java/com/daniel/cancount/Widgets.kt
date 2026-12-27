package com.daniel.cancount

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.SpannableString
import android.text.style.RelativeSizeSpan
import android.text.style.StyleSpan
import android.service.quicksettings.TileService
import android.view.View
import android.widget.RemoteViews
import android.widget.Toast
import androidx.core.graphics.ColorUtils
import com.daniel.cancount.calc.amount
import com.daniel.cancount.calc.dayKey
import com.daniel.cancount.calc.flavourColor
import com.daniel.cancount.calc.nextMidnight
import com.daniel.cancount.calc.weekDays
import com.daniel.cancount.data.Repo
import java.time.LocalDate

private const val MIDNIGHT = "com.daniel.cancount.MIDNIGHT"
private val NAMES = intArrayOf(R.id.q1, R.id.q2, R.id.q3)
private val BUTTONS = intArrayOf(R.id.b1, R.id.b2, R.id.b3)
private val CELLS = intArrayOf(R.id.c1, R.id.c2, R.id.c3)
private val STRIPES = intArrayOf(R.id.s1, R.id.s2, R.id.s3)

/** Redraws every widget and asks the tiles to refresh. Safe to call from any thread. */
fun refreshOutside(c: Context) = Repo.io.execute { try { drawWidgets(c) } catch (e: Exception) {} ; refreshTiles(c) }

private fun refreshTiles(c: Context) {
  for (t in listOf(RepeatTile::class.java, ScanTile::class.java)) TileService.requestListeningState(c, ComponentName(c, t))
}

private fun chart(bars: List<Double>, today: Int, accent: Int, idle: Int, mute: Int, fg: Int): Bitmap {
  val bmp = Bitmap.createBitmap(240, 130, Bitmap.Config.ARGB_8888)
  val g = Canvas(bmp); val p = Paint(Paint.ANTI_ALIAS_FLAG)
  p.textSize = 17f; p.textAlign = Paint.Align.CENTER
  val top = maxOf(1.0, bars.maxOrNull() ?: 1.0)
  for (i in 0..6) {
    val x = i * 34f + 8
    p.color = if (i == today) accent else idle
    val barTop = 106 - maxOf(5f, (bars[i] / top).toFloat() * 102)
    g.drawRoundRect(x, barTop, x + 24, 106f, 7f, 7f, p)
    g.drawRect(x, maxOf(barTop, 99f), x + 24, 106f, p) // square foot, like the app's chart
    p.color = if (i == today) fg else mute
    g.drawText("MTWTFSS"[i].toString(), x + 12, 127f, p)
  }
  return bmp
}

/* Flavour in bold with the brand small underneath. */
private fun label(brand: String, flavour: String): CharSequence {
  if (flavour.isBlank() || brand.isBlank()) return flavour.ifBlank { brand }
  val s = SpannableString("$flavour\n$brand")
  s.setSpan(StyleSpan(Typeface.BOLD), 0, flavour.length, 0)
  s.setSpan(RelativeSizeSpan(.85f), flavour.length + 1, s.length, 0)
  return s
}

/* Runs on Repo.io. Colours and style come from the app's current theme. */
private fun drawWidgets(c: Context) {
  val m = AppWidgetManager.getInstance(c)
  val kinds = listOf(CanWidget::class.java to R.layout.widget, QuickWidget::class.java to R.layout.widget_quick, MiniWidget::class.java to R.layout.widget_mini,
    TinyWidget::class.java to R.layout.widget_tiny)
  val placed = kinds.map { (cls, layout) -> layout to m.getAppWidgetIds(ComponentName(c, cls)) }
  if (placed.all { it.second.isEmpty() }) return

  val look = Repo.look(c)
  val colors = look.optJSONObject("colors")
  fun color(name: String, fallback: Int) = try { Color.parseColor("#" + colors!!.getString(name)) } catch (e: Exception) { fallback }
  val bg = color("bg", c.getColor(R.color.volt_bg)); val fg = color("fg", Color.WHITE)
  val mute = color("mute", Color.LTGRAY); val accent = color("a", c.getColor(R.color.volt_neon))
  val on = color("on", Color.BLACK)
  val card = color("card", bg); val line = color("line", ColorUtils.blendARGB(bg, fg, .2f))
  val pop = color("pop", accent); val popFg = color("popfg", on)
  val ink = color("ink", card); val inkFg = color("inkfg", fg); val popText = color("poptext", pop)
  val style = look.optString("style", "Solid")

  val today = LocalDate.now()
  val days = weekDays(today)
  val totals = Repo.totals(c, days)
  val now = totals[dayKey(System.currentTimeMillis())]
  val graph = chart(days.map { totals[it]?.mg ?: 0.0 }, today.dayOfWeek.value - 1, pop, fg, mute, fg)

  val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  val open = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), flags)
  val add = PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java).setAction("add").putExtra("add", true), flags)

  val drinks = Repo.slots(look)
  for ((layout, ids) in placed) for (id in ids) {
    val v = RemoteViews(c.packageName, layout)
    fun tint(view: Int, color: Int) = v.setInt(view, "setColorFilter", color)
    tint(R.id.bg, bg)
    v.setInt(R.id.bg, "setImageAlpha", if (style == "Clear") 150 else 255)
    tint(R.id.border, if (style == "Outline") pop else line)
    // The border sits behind the card, so it would show through a translucent one.
    v.setViewVisibility(R.id.border, if (style == "Clear") View.GONE else View.VISIBLE)
    tint(R.id.hero, ink); tint(R.id.heroShadow, pop); tint(R.id.logo, pop)
    v.setTextColor(R.id.label, popText)
    val mg = c.getString(R.string.widget_mg, Math.round(now?.mg ?: 0.0).toInt())
    v.setTextViewText(R.id.mg, SpannableString(mg).apply { setSpan(RelativeSizeSpan(.55f), mg.indexOf(' ').coerceAtLeast(0), mg.length, 0) })
    v.setTextColor(R.id.mg, inkFg)
    val cans = now?.cans ?: 0.0
    val quantity = if (cans % 1.0 == 0.0) cans.toInt() else 2
    v.setTextViewText(R.id.sub, c.resources.getQuantityString(R.plurals.widget_sub, quantity, amount(cans), Math.round(now?.ml ?: 0.0).toInt()))
    v.setTextColor(R.id.sub, ColorUtils.blendARGB(ink, inkFg, .75f))
    if (layout == R.layout.widget) {
      // A short widget has no room for the second line.
      val height = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
      for (extra in intArrayOf(R.id.sub, R.id.label)) v.setViewVisibility(extra, if (height in 1..129) View.GONE else View.VISIBLE)
    }
    tint(R.id.addShadow, line); tint(R.id.addBg, pop); tint(R.id.addIcon, popFg)
    v.setImageViewBitmap(R.id.chart, graph)
    // The 1x1 widget is one big quick-log button.
    v.setOnClickPendingIntent(R.id.bg, if (layout == R.layout.widget_tiny) add else open)
    if (layout == R.layout.widget_tiny) {
      val count = c.resources.getQuantityString(R.plurals.widget_cans, quantity, amount(cans))
      v.setTextViewText(R.id.cans, count)
      v.setTextColor(R.id.cans, ColorUtils.blendARGB(ink, inkFg, .75f))
      v.setContentDescription(R.id.bg, "$mg, $count. ${c.getString(R.string.widget_add)}")
    }
    v.setOnClickPendingIntent(R.id.add, add)
    for (i in 0..2) {
      val drink = drinks.getOrNull(i)
      v.setViewVisibility(CELLS[i], if (drink == null) View.INVISIBLE else View.VISIBLE)
      if (drink == null) continue
      v.setTextViewText(NAMES[i], label(drink.optString("brand"), drink.optString("flavour")))
      v.setTextColor(NAMES[i], fg)
      tint(BUTTONS[i], card)
      tint(STRIPES[i], flavourColor(drink.optString("flavour")) ?: accent)
      val tap = Intent(c, LogReceiver::class.java).setData(Uri.parse("voltlog://slot/$i")).putExtra("slot", i)
      v.setOnClickPendingIntent(CELLS[i], PendingIntent.getBroadcast(c, 10 + i, tap, flags))
    }
    m.updateAppWidget(id, v)
  }
  // roll "today" over at midnight
  val alarm = PendingIntent.getBroadcast(c, 2, Intent(c, CanWidget::class.java).setAction(MIDNIGHT), flags)
  c.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, nextMidnight(System.currentTimeMillis()) + 1000, alarm)
}

abstract class VoltWidget : AppWidgetProvider() {
  private fun redraw(c: Context) {
    val pending = goAsync()
    Repo.io.execute { try { drawWidgets(c) } catch (e: Exception) {} finally { pending.finish() } }
  }
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == MIDNIGHT || intent.action == Intent.ACTION_TIMEZONE_CHANGED || intent.action == Intent.ACTION_TIME_CHANGED) redraw(context)
    else super.onReceive(context, intent)
  }
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) = redraw(context)
  override fun onAppWidgetOptionsChanged(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int, newOptions: Bundle) = redraw(context)
}
/* The name CanWidget is kept so widgets already on the home screen survive the update. */
class CanWidget : VoltWidget()
class QuickWidget : VoltWidget()
class MiniWidget : VoltWidget()
class TinyWidget : VoltWidget()

private val lastTap = LongArray(4) { -10000L }
private const val REPEAT = 3

/** Logs the most recent drink again, from the Quick Settings tile. */
fun repeatLast(c: Context) = logOutside(c, REPEAT)

/** One-tap log from a widget button or tile. */
fun logOutside(c: Context, slot: Int, finished: () -> Unit = {}) {
  val app = c.applicationContext
  val time = SystemClock.elapsedRealtime()
  val doubleTap = synchronized(lastTap) { (time - lastTap[slot] < 2000).also { if (!it) lastTap[slot] = time } }
  if (doubleTap) return finished()  // accidental double tap
  Repo.io.execute {
    try {
      val repeated = if (slot == REPEAT) Repo.logLast(app) else null
      val logged = if (slot == REPEAT) repeated?.name else Repo.logSlot(app, slot)
      if (logged != null) {
        repeated?.let { UndoNotice.show(app, it) }
        val look = Repo.look(app)
        Handler(Looper.getMainLooper()).post {
          val message = app.getString(R.string.logged, logged)
          Toast.makeText(app, message, Toast.LENGTH_SHORT).show()
          Feedback.play(app, look.optBoolean("sound", true), look.optBoolean("haptic", true), look.optBoolean("strong"), background = true)
        }
        drawWidgets(app)
        refreshTiles(app)
      }
    } catch (e: Exception) {
    } finally { finished() }
  }
}

class LogReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync()
    logOutside(context, intent.getIntExtra("slot", 0).coerceIn(0, 2)) { pending.finish() }
  }
}
