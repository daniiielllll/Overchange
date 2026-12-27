package com.daniel.cancount.data

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase

@Entity(tableName = "drinks")
data class DrinkRow(@PrimaryKey val t: Long, val day: String, val mg: Double, val ml: Double, val cans: Double, val body: String)

@Entity(tableName = "meta")
data class MetaRow(@PrimaryKey val name: String, val value: String)

data class DayTotal(val day: String, val mg: Double, val ml: Double, val cans: Double)

@Dao
interface DrinkDao {
  @Query("SELECT * FROM drinks ORDER BY t") fun drinks(): List<DrinkRow>
  @Insert(onConflict = OnConflictStrategy.REPLACE) fun put(rows: List<DrinkRow>)
  @Insert(onConflict = OnConflictStrategy.IGNORE) fun add(row: DrinkRow): Long
  /** Keeps the stored text for recovery but takes the row out of totals. */
  @Query("UPDATE drinks SET mg = 0, ml = 0, cans = 0 WHERE t = :t") fun neutralize(t: Long)
  @Query("DELETE FROM drinks WHERE t IN (:ids)") fun delete(ids: List<Long>)
  @Query("SELECT day, SUM(mg) AS mg, SUM(ml) AS ml, SUM(cans) AS cans FROM drinks WHERE day IN (:days) GROUP BY day")
  fun totals(days: List<String>): List<DayTotal>
  @Query("SELECT name FROM meta") fun names(): List<String>
  /* A row over about 2 MB cannot be read at once on Android, so values come in pieces. */
  @Query("SELECT substr(value, :from, 400000) FROM meta WHERE name = :name") fun part(name: String, from: Int): String?
  fun meta(): List<MetaRow> = names().mapNotNull { n -> value(n)?.let { MetaRow(n, it) } }
  fun value(name: String): String? {
    val all = StringBuilder(part(name, 1) ?: return null)
    var from = 400001
    while (true) {
      val next = part(name, from)
      if (next.isNullOrEmpty()) return all.toString()
      all.append(next)
      from += 400000
    }
  }
  @Insert(onConflict = OnConflictStrategy.REPLACE) fun set(row: MetaRow)
  @Query("DELETE FROM meta WHERE name = :name") fun drop(name: String)
}

/* Changing a table means: raise version, add a Migration in Repo.open(). Never use destructive fallback. */
@Database(entities = [DrinkRow::class, MetaRow::class], version = 1, exportSchema = true)
abstract class VoltDb : RoomDatabase() {
  abstract fun dao(): DrinkDao
}
