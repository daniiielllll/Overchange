package com.daniel.cancount

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import com.daniel.cancount.data.Logged
import com.daniel.cancount.data.Repo

/* The silent "Undo" notification posted after the Repeat last tile logs a can. */
object UndoNotice {
  private const val CHANNEL = "tile_undo"
  private const val ID = 1
  private const val LIFETIME = 20_000L

  private fun manager(c: Context) = c.getSystemService(NotificationManager::class.java)

  /** Never affects the log: without permission nothing is shown. */
  fun show(c: Context, logged: Logged) {
    try {
      val m = manager(c)
      if (!m.areNotificationsEnabled()) return
      // Low importance: no sound, vibration or pop-up.
      m.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.undo_channel), NotificationManager.IMPORTANCE_LOW))
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      // The data URI keeps each log's Undo button separate.
      val undo = Intent(c, UndoReceiver::class.java).setData(Uri.parse("voltlog://undo/${logged.id}"))
      val action = Notification.Action.Builder(null, c.getString(R.string.undo_action), PendingIntent.getBroadcast(c, 30, undo, flags)).build()
      m.notify(logged.id, ID, Notification.Builder(c, CHANNEL)
        .setSmallIcon(R.drawable.ic_bolt)
        .setContentTitle(c.getString(R.string.logged, logged.name))
        .setContentIntent(PendingIntent.getActivity(c, 31, Intent(c, MainActivity::class.java), flags))
        .addAction(action)
        .setAutoCancel(true)
        .setLocalOnly(true)
        .setTimeoutAfter(LIFETIME)
        .build())
    } catch (e: Exception) {}
  }

  fun cancel(c: Context, id: String) = manager(c).cancel(id, ID)

  /* Permission is only asked of people who have the Repeat last tile, and only once. */
  fun tileSeen(c: Context) = c.getSharedPreferences("w", 0).edit().putBoolean("repeatTile", true).apply()

  fun shouldAsk(c: Context): Boolean {
    if (Build.VERSION.SDK_INT < 33) return false
    val p = c.getSharedPreferences("w", 0)
    return p.getBoolean("repeatTile", false) && !p.getBoolean("askedNotify", false) &&
      c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
  }

  fun asked(c: Context) = c.getSharedPreferences("w", 0).edit().putBoolean("askedNotify", true).apply()
}

class UndoReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.data?.lastPathSegment ?: return
    val app = context.applicationContext
    val pending = goAsync()
    Repo.io.execute {
      try {
        Repo.undoLog(app, id)
        UndoNotice.cancel(app, id)
        refreshOutside(app)
      } catch (e: Exception) {
      } finally {
        // queued behind the widget redraw, so the process stays alive until it is done
        Repo.io.execute { pending.finish() }
      }
    }
  }
}
