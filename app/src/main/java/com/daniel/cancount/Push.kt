package com.daniel.cancount

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.daniel.cancount.calc.dayKey
import com.daniel.cancount.data.Repo
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private const val CHANNEL = "pings"

class PushService : FirebaseMessagingService() {
  override fun onNewToken(token: String) {
    getSharedPreferences("w", 0).edit().putString("fcm", token).apply()
  }

  override fun onMessageReceived(m: RemoteMessage) {
    val d = m.data
    // a widget may have logged today without the server knowing
    if (d["type"] == "streak") {
      val today = dayKey(System.currentTimeMillis())
      val done = Repo.io.submit(java.util.concurrent.Callable { (Repo.totals(this, listOf(today))[today]?.cans ?: 0.0) > 0 }).get()
      if (done) return
    }
    val manager = getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(NotificationChannel(CHANNEL, "Pings", NotificationManager.IMPORTANCE_HIGH))
    val id = (d["ping"] ?: d["body"] ?: "").hashCode()
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val open = PendingIntent.getActivity(this, id, Intent(this, MainActivity::class.java).apply { if (d["ping"] != null || d["type"] == "ping") putExtra("action", "friends") }, flags)
    val n = Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.ic_bolt)
      .setContentTitle(d["title"]).setContentText(d["body"]).setContentIntent(open).setAutoCancel(true)
    d["replies"]?.split(",")?.forEachIndexed { i, pair ->
      val (reply, label) = pair.split(":")
      val intent = Intent(this, ReplyReceiver::class.java).putExtra("id", id).putExtra("url", d["url"])
        .putExtra("ping", d["ping"]).putExtra("user", d["user"]).putExtra("sig", d["sig"]).putExtra("reply", reply)
      n.addAction(Notification.Action.Builder(null, label, PendingIntent.getBroadcast(this, id * 31 + i, intent, flags)).build())
    }
    manager.notify("ping", id, n.build())
  }
}

class ReplyReceiver : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    val url = i.getStringExtra("url") ?: return
    if (!url.startsWith("https://")) return
    val body = JSONObject().put("type", "reply")
    for (k in listOf("ping", "user", "sig", "reply")) body.put(k, i.getStringExtra(k))
    val pending = goAsync()
    Thread {
      try {
        val con = URL(url).openConnection() as HttpURLConnection
        con.requestMethod = "POST"
        con.doOutput = true
        con.connectTimeout = 5000
        con.readTimeout = 5000
        con.outputStream.use { it.write(body.toString().toByteArray()) }
        if (con.responseCode == 200) c.getSystemService(NotificationManager::class.java).cancel("ping", i.getIntExtra("id", 0))
      } catch (e: Exception) {
        // The notification stays, so the person can tap it and answer in the app.
      } finally {
        pending.finish()
      }
    }.start()
  }
}
