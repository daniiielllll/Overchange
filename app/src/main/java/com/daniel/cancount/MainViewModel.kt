package com.daniel.cancount

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import com.daniel.cancount.data.Repo

/* Holds what must outlive the activity: screen state, a pending export and the database revision seen. */
class MainViewModel(app: Application, private val saved: SavedStateHandle) : AndroidViewModel(app) {
  var screen: String
    get() = saved["screen"] ?: ""
    set(value) { saved["screen"] = value }
  var export = ""
  var seen = 0

  fun load(): String { seen = Repo.revision; return Repo.load(getApplication<Application>()) }
  fun save(ops: String, done: (Boolean) -> Unit) = Repo.save(getApplication<Application>(), ops) { ok ->
    refreshOutside(getApplication<Application>())
    done(ok)
  }
  fun look(json: String) {
    Repo.io.execute { try { Repo.setLook(getApplication<Application>(), json) } catch (e: Exception) {} }
    refreshOutside(getApplication<Application>())
  }
}
