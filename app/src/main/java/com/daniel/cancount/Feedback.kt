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

  fun play(c: Context, sound: Boolean, haptic: Boolean) {
    if (haptic) c.getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createOneShot(20, VibrationEffect.DEFAULT_AMPLITUDE))
    if (!sound || c.getSystemService(AudioManager::class.java).ringerMode != AudioManager.RINGER_MODE_NORMAL) return
    try {
      val track = AudioTrack.Builder()
        .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(22050).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
        .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(samples.size * 2).build()
      track.write(samples, 0, samples.size)
      track.play()
      Handler(Looper.getMainLooper()).postDelayed({ track.release() }, 800)
    } catch (e: Exception) {}
  }
}
