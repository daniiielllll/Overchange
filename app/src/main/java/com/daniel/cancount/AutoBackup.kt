package com.daniel.cancount

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import androidx.work.*
import com.daniel.cancount.calc.staleBackups
import com.daniel.cancount.data.Repo
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Callable
import java.util.concurrent.TimeUnit

/* Weekly ZIP into a folder the user picked. Keeps the newest three. */
object AutoBackup {
  private const val WORK = "auto-backup"
  private const val PREFIX = "overcharge-auto-"
  private const val OLD_PREFIX = "voltlog-auto-"
  fun prefs(c: Context) = c.getSharedPreferences("auto", 0)

  fun state(c: Context): String = prefs(c).let {
    JSONObject().put("on", it.getBoolean("on", false)).put("folder", it.getString("tree", null) != null)
      .put("status", it.getString("status", "")).toString()
  }

  fun enable(c: Context, on: Boolean) {
    if (on && prefs(c).getString("tree", null) == null) return
    prefs(c).edit().putBoolean("on", on).apply()
    val work = WorkManager.getInstance(c)
    if (!on) work.cancelUniqueWork(WORK)
    else work.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, PeriodicWorkRequestBuilder<AutoBackupWorker>(7, TimeUnit.DAYS)
      .setConstraints(Constraints.Builder().setRequiresBatteryNotLow(true).build()).build())
  }

  /** Never call from Repo.io: it waits for that thread. Only the database read runs there, so zipping blocks nobody. */
  @Synchronized
  fun run(c: Context) {
    val now = SimpleDateFormat("yyyy-MM-dd-HHmmss", Locale.US).format(Date())
    var made: Uri? = null
    val status = try {
      val tree = Uri.parse(requireNotNull(prefs(c).getString("tree", null)) { "Choose a folder first" })
      val id = DocumentsContract.getTreeDocumentId(tree)
      val parent = DocumentsContract.buildDocumentUriUsingTree(tree, id)
      val state = Repo.io.submit(Callable { Repo.exportStateJson(c) }).get()
      val file = requireNotNull(DocumentsContract.createDocument(c.contentResolver, parent, "application/zip", "$PREFIX$now.zip")) { "Could not create the file" }
      made = file
      writeBackup(c, file, state)
      made = null
      // The new ZIP is complete: a problem while removing old ones must not report a failure.
      try { prune(c, tree, id) } catch (e: Exception) {}
      "Last backup: $now"
    } catch (e: Exception) {
      // Only remove a half-written file, never a finished backup.
      made?.let { try { DocumentsContract.deleteDocument(c.contentResolver, it) } catch (x: Exception) {} }
      "Failed $now: ${e.message}"
    }
    prefs(c).edit().putString("status", status).apply()
  }

  /* Keeps the newest three, counting backups made under the old name. */
  private fun prune(c: Context, tree: Uri, id: String) {
    val resolver = c.contentResolver
    val old = mutableListOf<Pair<String, String>>()
    val columns = arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME)
    resolver.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, id), columns, null, null, null)?.use {
      while (it.moveToNext()) {
        val doc = it.getString(0) ?: continue
        val name = it.getString(1) ?: continue
        old.add(name to doc)
      }
    }
    val stale = staleBackups(old.map { it.first }, listOf(PREFIX, OLD_PREFIX)).toSet()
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
