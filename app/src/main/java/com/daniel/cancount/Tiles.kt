package com.daniel.cancount

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.daniel.cancount.data.Repo

class RepeatTile : TileService() {
  override fun onStartListening() {
    UndoNotice.tileSeen(this)
    Repo.io.execute {
      val d = try { Repo.lastDrink(this) } catch (e: Exception) { null }
      Handler(Looper.getMainLooper()).post {
        val tile = qsTile ?: return@post
        tile.label = getString(R.string.tile_repeat)
        if (Build.VERSION.SDK_INT >= 29) tile.subtitle =
          d?.let { "${it.optString("brand")} ${it.optString("flavour")}" } ?: getString(R.string.tile_empty)
        tile.state = if (d == null) Tile.STATE_UNAVAILABLE else Tile.STATE_INACTIVE
        tile.updateTile()
      }
    }
  }
  override fun onClick() = repeatLast(this)
}

class ScanTile : TileService() {
  override fun onStartListening() {
    val tile = qsTile ?: return
    tile.state = Tile.STATE_INACTIVE
    tile.updateTile()
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  override fun onClick() {
    val intent = Intent(this, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      .putExtra("action", "scan")
    val open = Runnable {
      if (Build.VERSION.SDK_INT >= 34) {
        startActivityAndCollapse(PendingIntent.getActivity(this, 20, intent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
      } else {
        @Suppress("DEPRECATION")
        startActivityAndCollapse(intent)
      }
    }
    if (isLocked) unlockAndRun(open) else open.run()
  }
}
