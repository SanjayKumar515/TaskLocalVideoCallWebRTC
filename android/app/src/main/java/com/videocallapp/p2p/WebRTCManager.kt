package com.videocallapp.p2p

import android.content.Context
import android.media.AudioAttributes
import android.util.Log
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.Camera1Enumerator
import org.webrtc.Camera2Enumerator
import org.webrtc.CameraEnumerator
import org.webrtc.CameraVideoCapturer
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.IceCandidateErrorEvent
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpReceiver
import org.webrtc.RtpTransceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceTextureHelper
import org.webrtc.VideoSink
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import org.webrtc.audio.JavaAudioDeviceModule

class WebRTCManager(
  private val appContext: Context,
  private val listener: Listener,
) {
  interface Listener {
    fun onLocalIceCandidate(candidate: IceCandidate)
    fun onLocalSdpCreated(sdp: SessionDescription)
    fun onIceConnectionStateChanged(state: PeerConnection.IceConnectionState)
    fun onRemoteVideoTrackReady(available: Boolean)
    fun onLocalMediaStateChanged(micEnabled: Boolean, cameraEnabled: Boolean, isFrontCamera: Boolean)
    fun onWebRtcError(message: String)
  }

  private val eglLock = Any()
  private var _eglBase: EglBase? = EglBase.create()

  val eglBase: EglBase
    get() = getOrCreateEglBase()

  fun getOrCreateEglBase(): EglBase = synchronized(eglLock) {
    _eglBase ?: EglBase.create().also { _eglBase = it }
  }

  private val factoryLock = Any()
  private val mediaLock = Any()
  private val sinkLock = Any()
  private val iceLock = Any()

  private var peerConnectionFactory: PeerConnectionFactory? = null
  private var audioDeviceModule: JavaAudioDeviceModule? = null

  @Volatile
  private var peerConnection: PeerConnection? = null

  private var videoCapturer: CameraVideoCapturer? = null
  private var surfaceTextureHelper: SurfaceTextureHelper? = null
  private var localVideoSource: VideoSource? = null
  private var localAudioSource: AudioSource? = null
  private var localVideoTrack: VideoTrack? = null
  private var localAudioTrack: AudioTrack? = null
  private var remoteVideoTrack: VideoTrack? = null

  private var localSink: VideoSink? = null
  private var remoteSink: VideoSink? = null

  @Volatile
  private var isFrontCamera = true

  @Volatile
  private var isMicEnabled = true

  @Volatile
  private var isCameraEnabled = true

  @Volatile
  private var isAudioInterrupted = false

  @Volatile
  private var isCapturerRunning = false

  @Volatile
  private var pausedForBackground = false

  private var remoteDescriptionSet = false
  private val pendingRemoteIceCandidates = mutableListOf<IceCandidate>()

  private fun ensureFactory(): PeerConnectionFactory {
    synchronized(factoryLock) {
      peerConnectionFactory?.let { return it }

      val activeEgl = getOrCreateEglBase()

      PeerConnectionFactory.initialize(
        PeerConnectionFactory.InitializationOptions.builder(appContext)
          .setEnableInternalTracer(false)
          .createInitializationOptions()
      )

      val audioAttrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()

      val useHwAec = JavaAudioDeviceModule.isBuiltInAcousticEchoCancelerSupported()
      val useHwNs = JavaAudioDeviceModule.isBuiltInNoiseSuppressorSupported()

      val adm = JavaAudioDeviceModule.builder(appContext)
        .setAudioAttributes(audioAttrs)
        .setUseHardwareAcousticEchoCanceler(useHwAec)
        .setUseHardwareNoiseSuppressor(useHwNs)
        .setAudioRecordErrorCallback(object : JavaAudioDeviceModule.AudioRecordErrorCallback {
          override fun onWebRtcAudioRecordInitError(errorMessage: String?) {
            listener.onWebRtcError("Microphone init failed: ${errorMessage ?: "unknown error"}")
          }

          override fun onWebRtcAudioRecordStartError(
            errorCode: JavaAudioDeviceModule.AudioRecordStartErrorCode?,
            errorMessage: String?,
          ) {
            listener.onWebRtcError("Microphone start failed: ${errorMessage ?: errorCode?.name ?: "unknown error"}")
          }

          override fun onWebRtcAudioRecordError(errorMessage: String?) {
            listener.onWebRtcError("Microphone error: ${errorMessage ?: "unknown error"}")
          }
        })
        .setAudioTrackErrorCallback(object : JavaAudioDeviceModule.AudioTrackErrorCallback {
          override fun onWebRtcAudioTrackInitError(errorMessage: String?) {
            listener.onWebRtcError("Speaker audio init failed: ${errorMessage ?: "unknown error"}")
          }

          override fun onWebRtcAudioTrackStartError(
            errorCode: JavaAudioDeviceModule.AudioTrackStartErrorCode?,
            errorMessage: String?,
          ) {
            listener.onWebRtcError("Speaker audio start failed: ${errorMessage ?: errorCode?.name ?: "unknown error"}")
          }

          override fun onWebRtcAudioTrackError(errorMessage: String?) {
            listener.onWebRtcError("Speaker audio error: ${errorMessage ?: "unknown error"}")
          }
        })
        .createAudioDeviceModule()
      audioDeviceModule = adm

      val encoderFactory = DefaultVideoEncoderFactory(activeEgl.eglBaseContext, true, true)
      val decoderFactory = DefaultVideoDecoderFactory(activeEgl.eglBaseContext)

      val factory = PeerConnectionFactory.builder()
        .setAudioDeviceModule(adm)
        .setVideoEncoderFactory(encoderFactory)
        .setVideoDecoderFactory(decoderFactory)
        .createPeerConnectionFactory()
      peerConnectionFactory = factory
      return factory
    }
  }

  fun registerLocalSink(sink: VideoSink?) {
    synchronized(sinkLock) {
      if (localSink === sink) return
      val track = synchronized(mediaLock) { localVideoTrack }
      localSink?.let { old -> track?.removeSink(old) }
      localSink = sink
      if (sink != null) {
        track?.addSink(sink)
      }
    }
  }

  fun unregisterLocalSink(sink: VideoSink) {
    synchronized(sinkLock) {
      if (localSink === sink) {
        val track = synchronized(mediaLock) { localVideoTrack }
        track?.removeSink(sink)
        localSink = null
      }
    }
  }

  fun registerRemoteSink(sink: VideoSink?) {
    synchronized(sinkLock) {
      if (remoteSink === sink) return
      val track = remoteVideoTrack
      remoteSink?.let { old -> track?.removeSink(old) }
      remoteSink = sink
      if (sink != null) {
        track?.addSink(sink)
      }
    }
  }

  fun unregisterRemoteSink(sink: VideoSink) {
    synchronized(sinkLock) {
      if (remoteSink === sink) {
        remoteVideoTrack?.removeSink(sink)
        remoteSink = null
      }
    }
  }

  fun startLocalMedia(includeAudio: Boolean = true) {
    val factory = ensureFactory()
    val activeEgl = getOrCreateEglBase()

    var capturerToStart: CameraVideoCapturer? = null
    var capturerToStop: CameraVideoCapturer? = null
    var createdVideoTrack: VideoTrack? = null
    var cameraErrorMsg: String? = null

    synchronized(mediaLock) {
      if (localVideoTrack == null) {
        val camResult = createCameraCapturerWithFallback()
        if (camResult != null) {
          val (capturer, front) = camResult
          try {
            isFrontCamera = front
            videoCapturer = capturer
            val helper = SurfaceTextureHelper.create("WebRTCCapture", activeEgl.eglBaseContext)
            surfaceTextureHelper = helper
            val vSource = factory.createVideoSource(capturer.isScreencast)
            localVideoSource = vSource
            capturer.initialize(helper, appContext, vSource.capturerObserver)

            val vTrack = factory.createVideoTrack(LOCAL_VIDEO_TRACK_ID, vSource)
            vTrack.setEnabled(isCameraEnabled)
            localVideoTrack = vTrack
            createdVideoTrack = vTrack

            if (isCameraEnabled && !pausedForBackground) {
              capturerToStart = capturer
            }
          } catch (e: Exception) {
            cameraErrorMsg = "Camera unavailable: ${e.message}"
            Log.w(TAG, cameraErrorMsg, e)
            isCameraEnabled = false
            videoCapturer = null
            localVideoTrack = null
            try {
              capturer.dispose()
            } catch (_: Exception) {
            }
            try {
              localVideoSource?.dispose()
            } catch (_: Exception) {
            }
            localVideoSource = null
            try {
              surfaceTextureHelper?.stopListening()
              surfaceTextureHelper?.dispose()
            } catch (_: Exception) {
            }
            surfaceTextureHelper = null
            if (!includeAudio) {
              throw IllegalStateException(cameraErrorMsg)
            }
          }
        } else {
          cameraErrorMsg = "No usable camera found on device"
          isCameraEnabled = false
          if (!includeAudio) {
            throw IllegalStateException(cameraErrorMsg)
          }
        }
      } else {
        localVideoTrack?.setEnabled(isCameraEnabled)
        val existingCapturer = videoCapturer
        if (existingCapturer != null) {
          if (isCameraEnabled && !pausedForBackground) {
            capturerToStart = existingCapturer
          } else {
            capturerToStop = existingCapturer
          }
        }
      }

      if (includeAudio) {
        if (localAudioTrack == null) {
          val audioConstraints = MediaConstraints().apply {
            mandatory.add(MediaConstraints.KeyValuePair("googEchoCancellation", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("googAutoGainControl", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("googNoiseSuppression", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("googHighpassFilter", "true"))
          }
          val aSource = factory.createAudioSource(audioConstraints)
          localAudioSource = aSource
          val aTrack = factory.createAudioTrack(LOCAL_AUDIO_TRACK_ID, aSource)
          aTrack.setEnabled(isMicEnabled && !isAudioInterrupted)
          localAudioTrack = aTrack
        } else {
          localAudioTrack?.setEnabled(isMicEnabled && !isAudioInterrupted)
        }
      }
    }

    createdVideoTrack?.let { vTrack ->
      synchronized(sinkLock) {
        localSink?.let { vTrack.addSink(it) }
      }
    }

    capturerToStart?.let { startCaptureSafely(it) }
    capturerToStop?.let { stopCaptureSafely(it) }

    if (cameraErrorMsg != null) {
      listener.onWebRtcError("$cameraErrorMsg; continuing with audio")
    }

    emitLocalMediaState()
  }

  fun createPeerConnection() {
    closePeerConnectionOnly()
    val factory = ensureFactory()
    startLocalMedia(includeAudio = true)

    // Strictly local LAN / Hotspot host ICE candidates — zero STUN/TURN servers.
    // enableIceGatheringOnAnyAddressPorts ensures host candidates are gathered on Android
    // Mobile Hotspot interfaces (ap0 / swlan0) that ConnectivityManager does not track.
    val rtcConfig = PeerConnection.RTCConfiguration(emptyList()).apply {
      sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
      continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
      candidateNetworkPolicy = PeerConnection.CandidateNetworkPolicy.ALL
      enableIceGatheringOnAnyAddressPorts = true
      iceCandidatePoolSize = 0
    }

    var createdPc: PeerConnection? = null
    val pc = factory.createPeerConnection(rtcConfig, object : PeerConnection.Observer {
      private fun isActive(): Boolean = createdPc != null && peerConnection === createdPc

      override fun onSignalingChange(state: PeerConnection.SignalingState?) {}

      override fun onIceConnectionChange(newState: PeerConnection.IceConnectionState?) {
        if (newState == null || !isActive()) return
        listener.onIceConnectionStateChanged(newState)
      }

      override fun onIceConnectionReceivingChange(receiving: Boolean) {}

      override fun onIceGatheringChange(newState: PeerConnection.IceGatheringState?) {}

      override fun onIceCandidate(candidate: IceCandidate?) {
        if (candidate == null || !isActive()) return
        listener.onLocalIceCandidate(candidate)
      }

      override fun onIceCandidateError(event: IceCandidateErrorEvent?) {
        if (event != null && isActive()) {
          Log.w(TAG, "ICE candidate error ${event.errorCode}: ${event.errorText}")
        }
      }

      override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}

      override fun onAddStream(stream: MediaStream?) {
        if (!isActive()) return
        val videoTrack = stream?.videoTracks?.firstOrNull()
        if (videoTrack != null) {
          attachRemoteVideoTrack(videoTrack)
        }
      }

      override fun onRemoveStream(stream: MediaStream?) {}

      override fun onDataChannel(channel: DataChannel?) {}

      override fun onRenegotiationNeeded() {}

      override fun onAddTrack(receiver: RtpReceiver?, streams: Array<out MediaStream>?) {
        if (!isActive()) return
        val track = receiver?.track()
        if (track is VideoTrack) {
          attachRemoteVideoTrack(track)
        }
      }

      override fun onTrack(transceiver: RtpTransceiver?) {
        if (!isActive()) return
        val track = transceiver?.receiver?.track()
        if (track is VideoTrack) {
          attachRemoteVideoTrack(track)
        }
      }
    }) ?: throw IllegalStateException("Failed to create PeerConnection")

    val audioTrack: AudioTrack?
    val videoTrack: VideoTrack?
    synchronized(mediaLock) {
      audioTrack = localAudioTrack
      videoTrack = localVideoTrack
      createdPc = pc
      peerConnection = pc
    }

    audioTrack?.let { pc.addTrack(it, listOf(STREAM_ID)) }
    videoTrack?.let { pc.addTrack(it, listOf(STREAM_ID)) }
  }

  private fun attachRemoteVideoTrack(track: VideoTrack) {
    synchronized(sinkLock) {
      if (remoteVideoTrack === track) return
      remoteSink?.let { sink -> remoteVideoTrack?.removeSink(sink) }
      remoteVideoTrack = track
      track.setEnabled(true)
      remoteSink?.let { sink -> track.addSink(sink) }
    }
    listener.onRemoteVideoTrackReady(true)
  }

  fun createOffer() {
    val pc = peerConnection ?: return
    val constraints = MediaConstraints().apply {
      mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
      mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"))
    }
    pc.createOffer(object : SimpleSdpObserver() {
      override fun onCreateSuccess(sdp: SessionDescription?) {
        if (sdp == null || peerConnection !== pc) return
        pc.setLocalDescription(object : SimpleSdpObserver() {
          override fun onSetSuccess() {
            if (peerConnection !== pc) return
            listener.onLocalSdpCreated(sdp)
          }

          override fun onSetFailure(error: String?) {
            if (peerConnection !== pc) return
            listener.onWebRtcError("Failed to set local offer: $error")
          }
        }, sdp)
      }

      override fun onCreateFailure(error: String?) {
        if (peerConnection !== pc) return
        listener.onWebRtcError("Failed to create SDP offer: $error")
      }
    }, constraints)
  }

  fun handleRemoteOffer(sdpString: String) {
    val pc = peerConnection ?: return
    val remoteSdp = SessionDescription(SessionDescription.Type.OFFER, sdpString)
    pc.setRemoteDescription(object : SimpleSdpObserver() {
      override fun onSetSuccess() {
        if (peerConnection !== pc) return
        flushPendingIceCandidates(pc)
        val constraints = MediaConstraints().apply {
          mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
          mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"))
        }
        pc.createAnswer(object : SimpleSdpObserver() {
          override fun onCreateSuccess(sdp: SessionDescription?) {
            if (sdp == null || peerConnection !== pc) return
            pc.setLocalDescription(object : SimpleSdpObserver() {
              override fun onSetSuccess() {
                if (peerConnection !== pc) return
                listener.onLocalSdpCreated(sdp)
              }

              override fun onSetFailure(error: String?) {
                if (peerConnection !== pc) return
                listener.onWebRtcError("Failed to set local answer: $error")
              }
            }, sdp)
          }

          override fun onCreateFailure(error: String?) {
            if (peerConnection !== pc) return
            listener.onWebRtcError("Failed to create SDP answer: $error")
          }
        }, constraints)
      }

      override fun onSetFailure(error: String?) {
        if (peerConnection !== pc) return
        listener.onWebRtcError("Failed to set remote offer: $error")
      }
    }, remoteSdp)
  }

  fun handleRemoteAnswer(sdpString: String) {
    val pc = peerConnection ?: return
    val remoteSdp = SessionDescription(SessionDescription.Type.ANSWER, sdpString)
    pc.setRemoteDescription(object : SimpleSdpObserver() {
      override fun onSetSuccess() {
        if (peerConnection !== pc) return
        flushPendingIceCandidates(pc)
      }

      override fun onSetFailure(error: String?) {
        if (peerConnection !== pc) return
        listener.onWebRtcError("Failed to set remote answer: $error")
      }
    }, remoteSdp)
  }

  fun addRemoteIceCandidate(sdpMid: String, sdpMLineIndex: Int, candidateStr: String) {
    val candidate = IceCandidate(sdpMid, sdpMLineIndex, candidateStr)
    val pc = peerConnection
    synchronized(iceLock) {
      if (pc == null || !remoteDescriptionSet) {
        pendingRemoteIceCandidates.add(candidate)
        return
      }
    }
    pc?.addIceCandidate(candidate)
  }

  private fun flushPendingIceCandidates(pc: PeerConnection) {
    if (peerConnection !== pc) return
    val toFlush: List<IceCandidate>
    synchronized(iceLock) {
      remoteDescriptionSet = true
      toFlush = pendingRemoteIceCandidates.toList()
      pendingRemoteIceCandidates.clear()
    }
    toFlush.forEach { pc.addIceCandidate(it) }
  }

  fun switchCamera(onDone: (Boolean) -> Unit) {
    val capturer = synchronized(mediaLock) { videoCapturer } ?: run {
      onDone(isFrontCamera)
      return
    }
    capturer.switchCamera(object : CameraVideoCapturer.CameraSwitchHandler {
      override fun onCameraSwitchDone(isFront: Boolean) {
        isFrontCamera = isFront
        emitLocalMediaState()
        onDone(isFront)
      }

      override fun onCameraSwitchError(errorDescription: String?) {
        listener.onWebRtcError("Camera switch failed: $errorDescription")
        onDone(isFrontCamera)
      }
    })
  }

  fun toggleMicrophone(): Boolean {
    synchronized(mediaLock) {
      isMicEnabled = !isMicEnabled
      localAudioTrack?.setEnabled(isMicEnabled && !isAudioInterrupted)
    }
    emitLocalMediaState()
    return isMicEnabled
  }

  fun toggleCamera(): Boolean {
    val capturer: CameraVideoCapturer?
    val shouldStart: Boolean
    synchronized(mediaLock) {
      isCameraEnabled = !isCameraEnabled
      localVideoTrack?.setEnabled(isCameraEnabled)
      capturer = videoCapturer
      shouldStart = isCameraEnabled && !pausedForBackground
    }
    if (capturer != null) {
      if (shouldStart) {
        startCaptureSafely(capturer)
      } else {
        stopCaptureSafely(capturer)
      }
    }
    emitLocalMediaState()
    return isCameraEnabled
  }

  fun setAudioInterrupted(interrupted: Boolean) {
    synchronized(mediaLock) {
      isAudioInterrupted = interrupted
      localAudioTrack?.setEnabled(isMicEnabled && !isAudioInterrupted)
    }
  }

  fun pauseCameraForBackground() {
    val capturer = synchronized(mediaLock) {
      pausedForBackground = true
      videoCapturer
    }
    capturer?.let { stopCaptureSafely(it) }
  }

  fun resumeCameraForForeground() {
    val capturer = synchronized(mediaLock) {
      pausedForBackground = false
      if (isCameraEnabled) videoCapturer else null
    }
    capturer?.let { startCaptureSafely(it) }
  }

  fun isMicEnabled(): Boolean = isMicEnabled
  fun isCameraEnabled(): Boolean = isCameraEnabled
  fun isFrontCamera(): Boolean = isFrontCamera

  fun getCallStats(onResult: (Map<String, Any?>) -> Unit) {
    val pc = peerConnection
    if (pc == null) {
      onResult(emptyMap())
      return
    }
    pc.getStats { report ->
      var rttMs = -1
      var videoWidth = 0
      var videoHeight = 0
      var fps = 0.0
      var packetsLost = 0L
      var bytesReceived = 0L
      var bytesSent = 0L
      var localIp = ""
      var remoteIp = ""
      val candidateIps = mutableMapOf<String, String>()
      var activePairId = ""

      for (stats in report.statsMap.values) {
        when (stats.type) {
          "transport" -> {
            val selectedId = stats.members["selectedCandidatePairId"] as? String
            if (!selectedId.isNullOrBlank()) {
              activePairId = selectedId
            }
          }
          "local-candidate", "remote-candidate" -> {
            val ip = (stats.members["address"] ?: stats.members["ip"]) as? String
            if (!ip.isNullOrBlank()) {
              candidateIps[stats.id] = ip
            }
          }
          "inbound-rtp" -> {
            val kind = stats.members["kind"] as? String ?: stats.members["mediaType"] as? String
            if (kind == "video") {
              videoWidth = (stats.members["frameWidth"] as? Number)?.toInt() ?: videoWidth
              videoHeight = (stats.members["frameHeight"] as? Number)?.toInt() ?: videoHeight
              fps = (stats.members["framesPerSecond"] as? Number)?.toDouble() ?: fps
              packetsLost += (stats.members["packetsLost"] as? Number)?.toLong() ?: 0L
              bytesReceived += (stats.members["bytesReceived"] as? Number)?.toLong() ?: 0L
            } else if (kind == "audio") {
              packetsLost += (stats.members["packetsLost"] as? Number)?.toLong() ?: 0L
              bytesReceived += (stats.members["bytesReceived"] as? Number)?.toLong() ?: 0L
            }
          }
          "outbound-rtp" -> {
            bytesSent += (stats.members["bytesSent"] as? Number)?.toLong() ?: 0L
          }
        }
      }

      for (stats in report.statsMap.values) {
        if (stats.type == "candidate-pair") {
          val isNominated = (stats.members["nominated"] as? Boolean) == true
          val state = stats.members["state"] as? String
          if (stats.id == activePairId || (isNominated && state == "succeeded")) {
            val rttSec = (stats.members["currentRoundTripTime"] as? Number)?.toDouble()
            if (rttSec != null) {
              rttMs = (rttSec * 1000.0).toInt()
            }
            val localId = stats.members["localCandidateId"] as? String
            val remoteId = stats.members["remoteCandidateId"] as? String
            if (localId != null) localIp = candidateIps[localId].orEmpty()
            if (remoteId != null) remoteIp = candidateIps[remoteId].orEmpty()
          }
        }
      }

      onResult(
        mapOf(
          "rttMs" to rttMs,
          "videoWidth" to videoWidth,
          "videoHeight" to videoHeight,
          "fps" to fps.toInt(),
          "packetsLost" to packetsLost,
          "bytesReceived" to bytesReceived,
          "bytesSent" to bytesSent,
          "localCandidateIp" to localIp,
          "remoteCandidateIp" to remoteIp,
        )
      )
    }
  }

  fun resetMediaFlags() {
    synchronized(mediaLock) {
      isMicEnabled = true
      isCameraEnabled = true
      isAudioInterrupted = false
      pausedForBackground = false
    }
  }

  fun stopCallAndReleaseMedia() {
    closePeerConnectionOnly()

    val vTrack: VideoTrack?
    val capturer: CameraVideoCapturer?
    val vSource: VideoSource?
    val texHelper: SurfaceTextureHelper?
    val aTrack: AudioTrack?
    val aSource: AudioSource?

    synchronized(mediaLock) {
      vTrack = localVideoTrack
      localVideoTrack = null
      capturer = videoCapturer
      videoCapturer = null
      vSource = localVideoSource
      localVideoSource = null
      texHelper = surfaceTextureHelper
      surfaceTextureHelper = null
      aTrack = localAudioTrack
      localAudioTrack = null
      aSource = localAudioSource
      localAudioSource = null
      pausedForBackground = false
    }

    if (vTrack != null) {
      synchronized(sinkLock) {
        localSink?.let { sink -> vTrack.removeSink(sink) }
      }
      try {
        vTrack.dispose()
      } catch (_: Exception) {
      }
    }

    if (capturer != null) {
      stopCaptureSafely(capturer)
      try {
        capturer.dispose()
      } catch (_: Exception) {
      }
    }

    try {
      vSource?.dispose()
    } catch (_: Exception) {
    }

    try {
      texHelper?.stopListening()
      texHelper?.dispose()
    } catch (_: Exception) {
    }

    try {
      aTrack?.dispose()
    } catch (_: Exception) {
    }

    try {
      aSource?.dispose()
    } catch (_: Exception) {
    }

    isCapturerRunning = false
  }

  fun closePeerConnectionOnly() {
    synchronized(iceLock) {
      remoteDescriptionSet = false
      pendingRemoteIceCandidates.clear()
    }
    synchronized(sinkLock) {
      remoteSink?.let { sink -> remoteVideoTrack?.removeSink(sink) }
      remoteVideoTrack = null
    }
    listener.onRemoteVideoTrackReady(false)

    val pc = synchronized(mediaLock) {
      val current = peerConnection
      peerConnection = null
      current
    }
    if (pc != null) {
      try {
        pc.close()
      } catch (_: Exception) {
      }
      try {
        pc.dispose()
      } catch (_: Exception) {
      }
    }
  }

  fun releaseAll() {
    stopCallAndReleaseMedia()
    synchronized(factoryLock) {
      try {
        peerConnectionFactory?.dispose()
      } catch (_: Exception) {
      }
      peerConnectionFactory = null

      try {
        audioDeviceModule?.release()
      } catch (_: Exception) {
      }
      audioDeviceModule = null
    }

    synchronized(eglLock) {
      try {
        _eglBase?.release()
      } catch (_: Exception) {
      }
      _eglBase = null
    }
  }

  private fun createCameraCapturerWithFallback(): Pair<CameraVideoCapturer, Boolean>? {
    if (Camera2Enumerator.isSupported(appContext)) {
      try {
        createCameraCapturer(Camera2Enumerator(appContext))?.let { return it }
      } catch (e: Exception) {
        Log.w(TAG, "Camera2Enumerator failed, falling back to Camera1", e)
      }
    }
    return try {
      createCameraCapturer(Camera1Enumerator(true))
    } catch (e: Exception) {
      Log.w(TAG, "Camera1Enumerator failed", e)
      null
    }
  }

  private fun createCameraCapturer(enumerator: CameraEnumerator): Pair<CameraVideoCapturer, Boolean>? {
    val eventsHandler = object : CameraVideoCapturer.CameraEventsHandler {
      override fun onCameraError(errorDescription: String?) {
        isCapturerRunning = false
        listener.onWebRtcError("Camera error: ${errorDescription ?: "unknown"}")
      }

      override fun onCameraDisconnected() {
        isCapturerRunning = false
      }

      override fun onCameraFreezed(errorDescription: String?) {
        Log.w(TAG, "Camera freezed: $errorDescription")
      }

      override fun onCameraOpening(cameraName: String?) {}

      override fun onFirstFrameAvailable() {}

      override fun onCameraClosed() {
        isCapturerRunning = false
      }
    }

    val deviceNames = enumerator.deviceNames
    for (name in deviceNames) {
      if (enumerator.isFrontFacing(name)) {
        val capturer = enumerator.createCapturer(name, eventsHandler)
        if (capturer != null) return Pair(capturer, true)
      }
    }
    for (name in deviceNames) {
      if (!enumerator.isFrontFacing(name)) {
        val capturer = enumerator.createCapturer(name, eventsHandler)
        if (capturer != null) return Pair(capturer, false)
      }
    }
    return null
  }

  private fun startCaptureSafely(capturer: CameraVideoCapturer) {
    if (isCapturerRunning) return
    try {
      capturer.startCapture(DEFAULT_VIDEO_WIDTH, DEFAULT_VIDEO_HEIGHT, DEFAULT_VIDEO_FPS)
      isCapturerRunning = true
    } catch (e: Exception) {
      listener.onWebRtcError("Failed to start camera capture: ${e.message}")
    }
  }

  private fun stopCaptureSafely(capturer: CameraVideoCapturer) {
    if (!isCapturerRunning) return
    try {
      capturer.stopCapture()
    } catch (_: Exception) {
    }
    isCapturerRunning = false
  }

  private fun emitLocalMediaState() {
    listener.onLocalMediaStateChanged(isMicEnabled, isCameraEnabled, isFrontCamera)
  }

  private open class SimpleSdpObserver : SdpObserver {
    override fun onCreateSuccess(sdp: SessionDescription?) {}
    override fun onSetSuccess() {}
    override fun onCreateFailure(error: String?) {}
    override fun onSetFailure(error: String?) {}
  }

  companion object {
    private const val TAG = "WebRTCManager"
    private const val STREAM_ID = "ARDAMS"
    private const val LOCAL_VIDEO_TRACK_ID = "ARDAMSv0"
    private const val LOCAL_AUDIO_TRACK_ID = "ARDAMSa0"

    // Customizable video capture parameters for local Wi-Fi P2P quality
    const val DEFAULT_VIDEO_WIDTH = 1280
    const val DEFAULT_VIDEO_HEIGHT = 720
    const val DEFAULT_VIDEO_FPS = 30
  }
}
