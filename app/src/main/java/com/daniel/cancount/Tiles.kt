package com.daniel.cancount

import android.os.Build
import android.os.Handler
import android.os.Looper
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import com.daniel.cancount.data.Repo

abstract class LogTile(private val slot: Int) : TileService() {
  override fun onStartListening() {
    Repo.io.execute {
      val d = try { Repo.look(this).optJSONArray("top")?.optJSONObject(slot) } catch (e: Exception) { null }
      Handler(Looper.getMainLooper()).post {
        val tile = qsTile ?: return@post
        tile.label = d?.optString("flavour")?.ifBlank { d.optString("brand") } ?: getString(R.string.tile_name, slot + 1)
        if (Build.VERSION.SDK_INT >= 29) tile.subtitle = d?.optString("brand") ?: getString(R.string.tile_empty)
        tile.state = if (d == null) Tile.STATE_UNAVAILABLE else Tile.STATE_INACTIVE
        tile.updateTile()
      }
    }
  }
  override fun onClick() = logOutside(this, slot)
}
class Tile1 : LogTile(0)
class Tile2 : LogTile(1)
class Tile3 : LogTile(2)
