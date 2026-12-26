package com.example.overcharge // match your package name

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

interface RepeatLastDbBridge {
    data class LastDrink(
        val brand: String,
        val flavour: String,
        val eachMl: Int,
        val perMg: Double,
        val price: Double,
        val zero: Boolean?,
        val code: String?
    )

    fun getLastDrink(): LastDrink?
    fun insertRepeatedDrink(drink: LastDrink, timestampMs: Long): Long
    fun setLastExternalLog(id: Long, label: String)
    fun notifyWidgetsAndAppReload()
}

class RepeatLastTileService : TileService() {

    private val dbBridge: RepeatLastDbBridge by lazy {
        AppGraph.repeatLastBridge(applicationContext)
    }

    override fun onStartListening() {
        super.onStartListening()
        val last = dbBridge.getLastDrink()
        qsTile?.apply {
            state = if (last != null) Tile.STATE_INACTIVE else Tile.STATE_UNAVAILABLE
            label = "Repeat last"
            subtitle = last?.let { "${it.brand} ${it.flavour}".trim() } ?: "No drink yet"
            updateTile()
        }
    }

    override fun onClick() {
        super.onClick()
        val last = dbBridge.getLastDrink() ?: return
        val now = System.currentTimeMillis()
        val insertedId = dbBridge.insertRepeatedDrink(last, now)
        val label = "${last.brand} ${last.flavour}".trim()
        dbBridge.setLastExternalLog(insertedId, label)
        dbBridge.notifyWidgetsAndAppReload()

        qsTile?.apply {
            state = Tile.STATE_ACTIVE
            subtitle = "+1 $label"
            updateTile()
        }
    }
}
