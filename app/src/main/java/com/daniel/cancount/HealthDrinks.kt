package com.daniel.cancount

import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.health.connect.*
import android.health.connect.datatypes.NutritionRecord
import android.os.Build
import android.os.OutcomeReceiver
import androidx.work.*
import com.daniel.cancount.data.Repo
import org.json.JSONObject
import java.time.Instant
import java.util.concurrent.TimeUnit

/* Offers caffeine entries from Health Connect (Android 14+) as drinks. Nothing is logged without a Yes. */
object HealthDrinks {
  private const val CHANNEL = "health_drinks"
  private var asking = false // one dialog at a time; main thread only
  private fun prefs(c: Context) = c.getSharedPreferences("hc", 0)
  private fun pending(c: Context) = JSONObject(prefs(c).getString("pending", "{}")!!)
  private fun done(c: Context) = prefs(c).getStringSet("done", emptySet())!!
  private fun granted(c: Context, p: String) = c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

  fun connected(c: Context) = Build.VERSION.SDK_INT >= 34 && prefs(c).getBoolean("on", false) && granted(c, "android.permission.health.READ_NUTRITION")

  fun connect(a: Activity) {
    if (Build.VERSION.SDK_INT < 34) return
    val wanted = mutableListOf("android.permission.health.READ_NUTRITION", "android.permission.POST_NOTIFICATIONS")
    if (Build.VERSION.SDK_INT >= 35) wanted += "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"
    prefs(a).edit().putBoolean("on", true).apply()
    a.requestPermissions(wanted.toTypedArray(), 77)
    WorkManager.getInstance(a).enqueueUniquePeriodicWork("health", ExistingPeriodicWorkPolicy.KEEP,
      PeriodicWorkRequestBuilder<HealthWorker>(15, TimeUnit.MINUTES).build())
  }

  fun check(c: Context, after: () -> Unit = {}) {
    if (Build.VERSION.SDK_INT < 34 || !prefs(c).getBoolean("on", false) || !granted(c, "android.permission.health.READ_NUTRITION")) return after()
    val now = Instant.now()
    val request = ReadRecordsRequestUsingFilters.Builder(NutritionRecord::class.java)
      .setTimeRangeFilter(TimeInstantRangeFilter.Builder().setStartTime(now.minusSeconds(86400)).setEndTime(now).build()).build()
    c.getSystemService(HealthConnectManager::class.java).readRecords(request, Repo.io,
      object : OutcomeReceiver<ReadRecordsResponse<NutritionRecord>, HealthConnectException> {
        override fun onResult(result: ReadRecordsResponse<NutritionRecord>) {
          val waiting = pending(c)
          for (r in result.records) {
            val id = r.metadata.id
            val mg = Math.round((r.caffeine?.inGrams ?: 0.0) * 1000)
            val at = r.startTime.toEpochMilli()
            if (mg <= 0 || id in done(c) || waiting.has(id) || Repo.alreadyLogged(c, mg.toDouble(), at)) continue
            val item = JSONObject().put("name", r.mealName ?: c.getString(R.string.health_drink)).put("mg", mg).put("at", at)
            waiting.put(id, item)
            notify(c, id, item)
          }
          prefs(c).edit().putString("pending", waiting.toString()).apply()
          after()
        }
        override fun onError(error: HealthConnectException) = after()
      })
  }

  private fun notify(c: Context, id: String, item: JSONObject) {
    val m = c.getSystemService(NotificationManager::class.java)
    m.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.health_channel), NotificationManager.IMPORTANCE_HIGH))
    fun action(label: Int, yes: Boolean): Notification.Action {
      val i = Intent(c, HealthReceiver::class.java).setData(android.net.Uri.parse("voltlog://health/$yes/$id"))
      return Notification.Action.Builder(null, c.getString(label), PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE)).build()
    }
    m.notify(id, 2, Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_bolt)
      .setContentTitle(c.getString(R.string.health_found)).setContentText("${item.getString("name")} · ${item.getLong("mg")} mg")
      .addAction(action(R.string.health_yes, true)).addAction(action(R.string.health_no, false)).build())
  }

  /* Runs on Repo.io. A second answer for the same entry does nothing. */
  fun answer(c: Context, id: String, yes: Boolean) {
    val waiting = pending(c)
    val item = waiting.optJSONObject(id) ?: return
    if (yes) Repo.logHealth(c, item.getString("name"), item.getDouble("mg"), item.getLong("at"))
    waiting.remove(id)
    prefs(c).edit().putString("pending", waiting.toString()).putStringSet("done", done(c) + id).apply()
    c.getSystemService(NotificationManager::class.java).cancel(id, 2)
    if (yes) refreshOutside(c)
  }

  /* The same question inside the app, one drink at a time. */
  fun ask(a: Activity): Unit = check(a.applicationContext) {
    a.runOnUiThread {
      val waiting = pending(a)
      val id = waiting.keys().asSequence().firstOrNull()
      if (!asking && id != null && !a.isFinishing && !a.isDestroyed) {
        val item = waiting.getJSONObject(id)
        fun reply(yes: Boolean) = Repo.io.execute { answer(a.applicationContext, id, yes); a.runOnUiThread { ask(a) } }
        asking = true
        AlertDialog.Builder(a).setTitle(R.string.health_found).setMessage("${item.getString("name")} · ${item.getLong("mg")} mg")
          .setPositiveButton(R.string.health_yes) { _, _ -> reply(true) }.setNegativeButton(R.string.health_no) { _, _ -> reply(false) }
          .setOnDismissListener { asking = false }.show()
      }
    }
  }
}

class HealthReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val parts = intent.data?.pathSegments ?: return
    val result = goAsync()
    Repo.io.execute {
      try { HealthDrinks.answer(context.applicationContext, parts[1], parts[0] == "true") } finally { result.finish() }
    }
  }
}

class HealthWorker(c: Context, p: WorkerParameters) : Worker(c, p) {
  override fun doWork(): Result {
    val latch = java.util.concurrent.CountDownLatch(1)
    HealthDrinks.check(applicationContext) { latch.countDown() }
    latch.await(30, TimeUnit.SECONDS)
    return Result.success()
  }
}
