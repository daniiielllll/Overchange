package com.daniel.cancount

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.HapticFeedbackConstants
import android.view.View
import com.daniel.cancount.calc.popFizz

/* Pop-fizz and haptic tick for every log. Silent and vibrate modes mute the sound. */
object Feedback {
  private val samples by lazy { popFizz() }
  private val main = Handler(Looper.getMainLooper())
  private var track: AudioTrack? = null
  private val release = Runnable { track?.release(); track = null }

  /** System haptics, matched to the action: "tap", "remove", "log" or "badge". Main thread only. */
  fun tick(v: View, kind: String) {
    val newer = Build.VERSION.SDK_INT >= 30
    val confirm = if (newer) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
    when (kind) {
      "log" -> v.performHapticFeedback(confirm)
      "remove" -> v.performHapticFeedback(if (newer) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS)
      "badge" -> { v.performHapticFeedback(confirm); main.postDelayed({ v.performHapticFeedback(confirm) }, 140) }
      else -> v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
    }
  }

  /** Main thread only. With no view (widgets and tiles) the vibrator is driven directly. */
  @Suppress("DEPRECATION")
  fun play(c: Context, sound: Boolean, haptic: Boolean, view: View? = null) {
    if (haptic) {
      if (view != null) tick(view, "log")
      // Marked as a notification, because Android drops unmarked vibration from the background.
      else c.getSystemService(Vibrator::class.java)?.vibrate(
        VibrationEffect.createOneShot(20, 80),  // short and soft
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
    }
    if (!sound || c.getSystemService(AudioManager::class.java).ringerMode != AudioManager.RINGER_MODE_NORMAL) return
    try {
      main.removeCallbacks(release)
      val t = track ?: build().also { track = it }
      // One track, restarted from the top, so quick logs never stack up.
      if (t.playState != AudioTrack.PLAYSTATE_STOPPED) t.stop()
      t.reloadStaticData()
      t.play()
      main.postDelayed(release, 5000)
    } catch (e: Exception) { release.run() }
  }

  private fun build(): AudioTrack {
    val t = AudioTrack.Builder()
      .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(22050).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
      .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(samples.size * 2).build()
    t.write(samples, 0, samples.size)
    return t
  }
}
