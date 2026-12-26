package com.daniel.cancount

import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import android.provider.DocumentsContract
import androidx.work.*
import com.daniel.cancount.calc.backupWarning
import com.daniel.cancount.calc.staleBackups
import com.daniel.cancount.calc.verifyThenPrune
import com.daniel.cancount.data.Repo
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Callable
import java.util.concurrent.TimeUnit

/* Scheduled ZIP into a folder the user picked. Every new ZIP is read back before any old one is removed. */
object AutoBackup {
  private const val WORK = "auto-backup"
  private const val PREFIX = "overcharge-auto-"
  private const val OLD_PREFIX = "voltlog-auto-"
  private val DAYS = mapOf("daily" to 1L, "weekly" to 7L, "monthly" to 30L)
  private fun stamp() = SimpleDateFormat("yyyy-MM-dd-HHmmss", Locale.US)

  /* "since" is the last good folder backup, or when the schedule or folder was set. */
  fun prefs(c: Context) = c.getSharedPreferences("auto", 0).also { p ->
    if (p.contains("since")) return@also
    // first run after updating from the weekly-only version
    val status = p.getString("status", "")!!
    val last = try { stamp().parse(status.removePrefix("Last backup: "))?.time } catch (e: Exception) { null }
    p.edit().putLong("since", last ?: System.currentTimeMillis())
      .putBoolean("failed", status.startsWith("Failed ") && p.getString("tree", null) != null).apply()
  }

  private fun every(p: SharedPreferences) = if (p.getBoolean("on", false)) p.getString("every", "weekly")!! else "off"

  fun state(c: Context): String = prefs(c).let {
    val manual = it.getString("manual", "")!!
    val warning = backupWarning(it.getBoolean("failed", false) || manual.isNotEmpty(), DAYS[every(it)], it.getLong("since", 0), System.currentTimeMillis())
    val status = it.getString("status", "")!!
    JSONObject().put("every", every(it)).put("keep", it.getInt("keep", 3)).put("folder", it.getString("tree", null) != null)
      .put("status", status).put("warning", warning)
      .put("detail", if (manual.isNotEmpty() && !it.getBoolean("failed", false)) manual else status).toString()
  }

  fun schedule(c: Context, every: String) {
    val p = prefs(c)
    val days = DAYS[every]
    if (every == every(p) || (days != null && p.getString("tree", null) == null)) return
    val work = WorkManager.getInstance(c)
    if (days == null) {
      p.edit().putBoolean("on", false).apply()
      work.cancelUniqueWork(WORK)
      return
    }
    p.edit().putBoolean("on", true).putString("every", every).putLong("since", System.currentTimeMillis()).apply()
    work.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.UPDATE, PeriodicWorkRequestBuilder<AutoBackupWorker>(days, TimeUnit.DAYS)
      .setConstraints(Constraints.Builder().setRequiresBatteryNotLow(true).build()).build())
  }

  /** Takes effect after the next verified backup: nothing is deleted just by changing it. */
  fun setKeep(c: Context, n: Int) = prefs(c).edit().putInt("keep", n.coerceIn(1, 100)).apply()

  fun setFolder(c: Context, tree: String) = prefs(c).edit().putString("tree", tree).putLong("since", System.currentTimeMillis())
    .remove("status").remove("failed").remove("manual").apply()

  /** Result of an export the user saved by hand. */
  fun exported(c: Context, ok: Boolean) = prefs(c).edit().putString("manual", if (ok) "" else "Export failed ${stamp().format(Date())}").apply()

  /** Never call from Repo.io: it waits for that thread. Only the database read runs there, so zipping blocks nobody. */
  @Synchronized
  fun run(c: Context) {
    val prefs = prefs(c)
    val folder = prefs.getString("tree", null)
    if (folder == null) { prefs.edit().putString("status", "Choose a folder first").apply(); return }
    val now = stamp().format(Date())
    var made: Uri? = null
    try {
      val tree = Uri.parse(folder)
      val id = DocumentsContract.getTreeDocumentId(tree)
      val parent = DocumentsContract.buildDocumentUriUsingTree(tree, id)
      val state = Repo.io.submit(Callable { Repo.exportStateJson(c) }).get()
      val file = requireNotNull(DocumentsContract.createDocument(c.contentResolver, parent, "application/zip", "$PREFIX$now.zip")) { "Could not create the file" }
      made = file
      val names = writeBackup(c, file, state)
      verifyThenPrune({ verifyBackupAt(c, file, names) }) { prune(c, tree, id, DocumentsContract.getDocumentId(file)) }
      prefs.edit().putString("status", "Last backup: $now").putLong("since", System.currentTimeMillis())
        .putBoolean("failed", false).remove("manual").apply()
    } catch (e: Exception) {
      // Only the new, unverified file is removed, never an earlier backup.
      made?.let { try { DocumentsContract.deleteDocument(c.contentResolver, it) } catch (x: Exception) {} }
      prefs.edit().putString("status", "Failed $now: ${e.message}").putBoolean("failed", true).apply()
    }
  }

  /* Keeps the newest N, counting the one just verified and any made under the old name. */
  private fun prune(c: Context, tree: Uri, id: String, newest: String) {
    val resolver = c.contentResolver
    val old = mutableListOf<Pair<String, String>>()
    val columns = arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME)
    resolver.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, id), columns, null, null, null)?.use {
      while (it.moveToNext()) {
        val doc = it.getString(0) ?: continue
        val name = it.getString(1) ?: continue
        // the new file is never a candidate, even if the clock was changed
        if (doc != newest) old.add(name to doc)
      }
    }
    val stale = staleBackups(old.map { it.first }, listOf(PREFIX, OLD_PREFIX), prefs(c).getInt("keep", 3) - 1).toSet()
    old.filter { it.first in stale }.forEach {
      try { DocumentsContract.deleteDocument(resolver, DocumentsContract.buildDocumentUriUsingTree(tree, it.second)) } catch (e: Exception) {}
    }
  }
}

class AutoBackupWorker(c: Context, p: WorkerParameters) : Worker(c, p) {
  override fun doWork(): Result {
    AutoBackup.run(applicationContext)
    return Result.success()
  }
}
