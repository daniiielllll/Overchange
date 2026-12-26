package com.daniel.cancount

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import com.daniel.cancount.calc.popFizz

/* Pop-fizz and haptic tick for every log. Silent and vibrate modes mute the sound. */
object Feedback {
  private val samples by lazy { popFizz() }
  private val main = Handler(Looper.getMainLooper())
  private var track: AudioTrack? = null
  private val release = Runnable { track?.release(); track = null }

  /** A distinct pattern per kind of action: "tap", "choice", "nav", "remove", "log" or "badge". */
  @Suppress("DEPRECATION")
  fun buzz(c: Context, kind: String, strong: Boolean, background: Boolean = false) {
    val vibrator = c.getSystemService(Vibrator::class.java) ?: return
    // pairs of pause and pulse, in milliseconds, with a level for each
    val (times, levels) = when (kind) {
      "tap" -> longArrayOf(0, 18) to intArrayOf(0, 110)
      "choice" -> longArrayOf(0, 14, 50, 14) to intArrayOf(0, 120, 0, 120)
      "nav" -> longArrayOf(0, 28) to intArrayOf(0, 150)
      "remove" -> longArrayOf(0, 40, 60, 40) to intArrayOf(0, 200, 0, 200)
      "badge" -> longArrayOf(0, 30, 60, 30, 60, 70) to intArrayOf(0, 150, 0, 190, 0, 230)
      else -> longArrayOf(0, 45) to intArrayOf(0, 200)
    }
    if (strong) for (i in 1 until times.size step 2) {
      times[i] = times[i] * 8 / 5
      levels[i] = minOf(255, levels[i] * 7 / 5)
    }
    val effect = VibrationEffect.createWaveform(times, levels, -1)
    // Marked as a notification, because Android drops unmarked vibration from the background.
    if (background) vibrator.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
    else vibrator.vibrate(effect)
  }

  /** Main thread only. Widgets and tiles log from the background. */
  fun play(c: Context, sound: Boolean, haptic: Boolean, strong: Boolean = false, background: Boolean = false) {
    if (haptic) buzz(c, "log", strong, background)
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
