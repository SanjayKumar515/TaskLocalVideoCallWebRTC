package com.videocallapp.p2p

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build

class AudioFocusAndRoutingManager(
  context: Context,
  private val listener: Listener,
) {
  interface Listener {
    fun onAudioInterruption(interrupted: Boolean, reason: String)
    fun onSpeakerStateChanged(enabled: Boolean)
  }

  private val audioManager =
    context.applicationContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  private var focusRequest: AudioFocusRequest? = null
  private var hasFocus = false
  private var isActiveForCall = false
  private var previousMode = AudioManager.MODE_NORMAL
  private var previousSpeakerphone = false
  private var speakerEnabled = true

  private val focusChangeListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
    when (focusChange) {
      AudioManager.AUDIOFOCUS_LOSS,
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
        listener.onAudioInterruption(true, "Audio interrupted by another app or phone call")
      }
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
        // Do not mute the active voice call microphone for transient notification ducks.
      }
      AudioManager.AUDIOFOCUS_GAIN -> {
        if (isActiveForCall) {
          applyCallAudioRouting()
        }
        listener.onAudioInterruption(false, "Audio focus restored")
      }
    }
  }

  fun acquireForCall(defaultSpeaker: Boolean = true) {
    if (!isActiveForCall) {
      previousMode = audioManager.mode
      @Suppress("DEPRECATION")
      previousSpeakerphone = audioManager.isSpeakerphoneOn
      isActiveForCall = true
    }
    speakerEnabled = defaultSpeaker
    requestFocus()
    applyCallAudioRouting()
    listener.onSpeakerStateChanged(speakerEnabled)
  }

  fun toggleSpeaker(): Boolean {
    speakerEnabled = !speakerEnabled
    if (isActiveForCall) {
      applySpeakerRouting()
    }
    listener.onSpeakerStateChanged(speakerEnabled)
    return speakerEnabled
  }

  fun isSpeakerEnabled(): Boolean = speakerEnabled

  fun release() {
    if (!isActiveForCall) return
    isActiveForCall = false
    abandonFocus()
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        audioManager.clearCommunicationDevice()
      }
      @Suppress("DEPRECATION")
      audioManager.isSpeakerphoneOn = previousSpeakerphone
      audioManager.mode = previousMode
    } catch (_: Exception) {
    }
  }

  private fun applyCallAudioRouting() {
    try {
      audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
      applySpeakerRouting()
    } catch (_: Exception) {
    }
  }

  private fun applySpeakerRouting() {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val devices = audioManager.availableCommunicationDevices
        if (speakerEnabled) {
          val speaker = devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
          if (speaker != null) {
            audioManager.setCommunicationDevice(speaker)
          }
        } else {
          val preferred = devices.firstOrNull {
            it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
              it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
              it.type == AudioDeviceInfo.TYPE_USB_HEADSET ||
              it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
              it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
          }
          if (preferred != null) {
            audioManager.setCommunicationDevice(preferred)
          } else {
            audioManager.clearCommunicationDevice()
          }
        }
      }
      @Suppress("DEPRECATION")
      audioManager.isSpeakerphoneOn = speakerEnabled
    } catch (_: Exception) {
      try {
        @Suppress("DEPRECATION")
        audioManager.isSpeakerphoneOn = speakerEnabled
      } catch (_: Exception) {
      }
    }
  }

  private fun requestFocus() {
    if (hasFocus) return
    val result = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val attributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
      val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(attributes)
        .setAcceptsDelayedFocusGain(true)
        .setOnAudioFocusChangeListener(focusChangeListener)
        .build()
      focusRequest = req
      audioManager.requestAudioFocus(req)
    } else {
      @Suppress("DEPRECATION")
      audioManager.requestAudioFocus(
        focusChangeListener,
        AudioManager.STREAM_VOICE_CALL,
        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT,
      )
    }
    hasFocus = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
  }

  private fun abandonFocus() {
    if (!hasFocus && focusRequest == null) return
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        focusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
        focusRequest = null
      } else {
        @Suppress("DEPRECATION")
        audioManager.abandonAudioFocus(focusChangeListener)
      }
    } catch (_: Exception) {
    }
    hasFocus = false
  }
}
