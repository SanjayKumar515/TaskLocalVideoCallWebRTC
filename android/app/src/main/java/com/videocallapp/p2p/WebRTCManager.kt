package com.videocallapp.p2p

import android.content.Context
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

  val eglBase: EglBase = EglBase.create()

  private var peerConnectionFactory: PeerConnectionFactory? = null
  private var audioDeviceModule: JavaAudioDeviceModule? = null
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

  private var isFrontCamera = true
  private var isMicEnabled = true
  private var isCameraEnabled = true
  private var isAudioInterrupted = false
  private var isCapturerRunning = false
  private var pausedForBackground = false

  private var remoteDescriptionSet = false
  private val pendingRemoteIceCandidates = mutableListOf<IceCandidate>()
  private val lock = Any()

  @Synchronized
  private fun ensureFactory() {
    if (peerConnectionFactory != null) return

    PeerConnectionFactory.initialize(
      PeerConnectionFactory.InitializationOptions.builder(appContext)
        .setEnableInternalTracer(false)
        .createInitializationOptions()
    )

    val adm = JavaAudioDeviceModule.builder(appContext)
      .setUseHardwareAcousticEchoCanceler(true)
      .setUseHardwareNoiseSuppressor(true)
      .createAudioDeviceModule()
    audioDeviceModule = adm

    val encoderFactory = DefaultVideoEncoderFactory(eglBase.eglBaseContext, true, true)
    val decoderFactory = DefaultVideoDecoderFactory(eglBase.eglBaseContext)

    peerConnectionFactory = PeerConnectionFactory.builder()
      .setAudioDeviceModule(adm)
      .setVideoEncoderFactory(encoderFactory)
      .setVideoDecoderFactory(decoderFactory)
      .createPeerConnectionFactory()
  }

  @Synchronized
  fun registerLocalSink(sink: VideoSink?) {
    if (localSink === sink) return
    localSink?.let { old -> localVideoTrack?.removeSink(old) }
    localSink = sink
    if (sink != null) {
      localVideoTrack?.addSink(sink)
    }
  }

  @Synchronized
  fun unregisterLocalSink(sink: VideoSink) {
    if (localSink === sink) {
      localVideoTrack?.removeSink(sink)
      localSink = null
    }
  }

  @Synchronized
  fun registerRemoteSink(sink: VideoSink?) {
    if (remoteSink === sink) return
    remoteSink?.let { old -> remoteVideoTrack?.removeSink(old) }
    remoteSink = sink
    if (sink != null) {
      remoteVideoTrack?.addSink(sink)
    }
  }

  @Synchronized
  fun unregisterRemoteSink(sink: VideoSink) {
    if (remoteSink === sink) {
      remoteVideoTrack?.removeSink(sink)
      remoteSink = null
    }
  }

  @Synchronized
  fun startLocalMedia(includeAudio: Boolean = true) {
    ensureFactory()
    val factory = peerConnectionFactory ?: throw IllegalStateException("PeerConnectionFactory failed")

    if (localVideoTrack == null) {
      val enumerator: CameraEnumerator = if (Camera2Enumerator.isSupported(appContext)) {
        Camera2Enumerator(appContext)
      } else {
        Camera1Enumerator(true)
      }
      val (capturer, front) = createCameraCapturer(enumerator)
        ?: throw IllegalStateException("No usable camera found on device")

      isFrontCamera = front
      videoCapturer = capturer
      surfaceTextureHelper = SurfaceTextureHelper.create("WebRTCCapture", eglBase.eglBaseContext)
      localVideoSource = factory.createVideoSource(capturer.isScreencast)
      capturer.initialize(surfaceTextureHelper, appContext, localVideoSource!!.capturerObserver)

      if (isCameraEnabled) {
        startCaptureSafely(capturer)
      }

      val vTrack = factory.createVideoTrack(LOCAL_VIDEO_TRACK_ID, localVideoSource)
      vTrack.setEnabled(isCameraEnabled)
      localVideoTrack = vTrack
      localSink?.let { vTrack.addSink(it) }
    }

    if (includeAudio && localAudioTrack == null) {
      val audioConstraints = MediaConstraints().apply {
        mandatory.add(MediaConstraints.KeyValuePair("googEchoCancellation", "true"))
        mandatory.add(MediaConstraints.KeyValuePair("googAutoGainControl", "true"))
        mandatory.add(MediaConstraints.KeyValuePair("googNoiseSuppression", "true"))
        mandatory.add(MediaConstraints.KeyValuePair("googHighpassFilter", "true"))
      }
      localAudioSource = factory.createAudioSource(audioConstraints)
      val aTrack = factory.createAudioTrack(LOCAL_AUDIO_TRACK_ID, localAudioSource)
      aTrack.setEnabled(isMicEnabled && !isAudioInterrupted)
      localAudioTrack = aTrack
    }

    emitLocalMediaState()
  }

  @Synchronized
  fun createPeerConnection() {
    closePeerConnectionOnly()
    ensureFactory()
    startLocalMedia(includeAudio = true)

    val factory = peerConnectionFactory ?: throw IllegalStateException("PeerConnectionFactory unavailable")

    // Strictly local LAN / Hotspot host ICE candidates — zero STUN/TURN servers
    val rtcConfig = PeerConnection.RTCConfiguration(emptyList()).apply {
      sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
      continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
      iceCandidatePoolSize = 0
    }

    val pc = factory.createPeerConnection(rtcConfig, object : PeerConnection.Observer {
      override fun onSignalingChange(state: PeerConnection.SignalingState?) {}

      override fun onIceConnectionChange(newState: PeerConnection.IceConnectionState?) {
        if (newState != null) {
          listener.onIceConnectionStateChanged(newState)
        }
      }

      override fun onIceConnectionReceivingChange(receiving: Boolean) {}

      override fun onIceGatheringChange(newState: PeerConnection.IceGatheringState?) {}

      override fun onIceCandidate(candidate: IceCandidate?) {
        if (candidate != null) {
          listener.onLocalIceCandidate(candidate)
        }
      }

      override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}

      override fun onAddStream(stream: MediaStream?) {
        val videoTrack = stream?.videoTracks?.firstOrNull()
        if (videoTrack != null) {
          attachRemoteVideoTrack(videoTrack)
        }
      }

      override fun onRemoveStream(stream: MediaStream?) {}

      override fun onDataChannel(channel: DataChannel?) {}

      override fun onRenegotiationNeeded() {}

      override fun onAddTrack(receiver: RtpReceiver?, streams: Array<out MediaStream>?) {
        val track = receiver?.track()
        if (track is VideoTrack) {
          attachRemoteVideoTrack(track)
        }
      }

      override fun onTrack(transceiver: RtpTransceiver?) {
        val track = transceiver?.receiver?.track()
        if (track is VideoTrack) {
          attachRemoteVideoTrack(track)
        }
      }
    }) ?: throw IllegalStateException("Failed to create PeerConnection")

    localAudioTrack?.let { pc.addTrack(it, listOf(STREAM_ID)) }
    localVideoTrack?.let { pc.addTrack(it, listOf(STREAM_ID)) }

    peerConnection = pc
  }

  @Synchronized
  private fun attachRemoteVideoTrack(track: VideoTrack) {
    if (remoteVideoTrack === track) return
    remoteSink?.let { sink -> remoteVideoTrack?.removeSink(sink) }
    remoteVideoTrack = track
    track.setEnabled(true)
    remoteSink?.let { sink -> track.addSink(sink) }
    listener.onRemoteVideoTrackReady(true)
  }

  fun createOffer() {
    val pc = synchronized(this) { peerConnection } ?: return
    val constraints = MediaConstraints().apply {
      mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
      mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"))
    }
    pc.createOffer(object : SimpleSdpObserver() {
      override fun onCreateSuccess(sdp: SessionDescription?) {
        if (sdp == null) return
        pc.setLocalDescription(object : SimpleSdpObserver() {
          override fun onSetSuccess() {
            listener.onLocalSdpCreated(sdp)
          }

          override fun onSetFailure(error: String?) {
            listener.onWebRtcError("Failed to set local offer: $error")
          }
        }, sdp)
      }

      override fun onCreateFailure(error: String?) {
        listener.onWebRtcError("Failed to create SDP offer: $error")
      }
    }, constraints)
  }

  fun handleRemoteOffer(sdpString: String) {
    val pc = synchronized(this) { peerConnection } ?: return
    val remoteSdp = SessionDescription(SessionDescription.Type.OFFER, sdpString)
    pc.setRemoteDescription(object : SimpleSdpObserver() {
      override fun onSetSuccess() {
        flushPendingIceCandidates()
        val constraints = MediaConstraints().apply {
          mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
          mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"))
        }
        pc.createAnswer(object : SimpleSdpObserver() {
          override fun onCreateSuccess(sdp: SessionDescription?) {
            if (sdp == null) return
            pc.setLocalDescription(object : SimpleSdpObserver() {
              override fun onSetSuccess() {
                listener.onLocalSdpCreated(sdp)
              }

              override fun onSetFailure(error: String?) {
                listener.onWebRtcError("Failed to set local answer: $error")
              }
            }, sdp)
          }

          override fun onCreateFailure(error: String?) {
            listener.onWebRtcError("Failed to create SDP answer: $error")
          }
        }, constraints)
      }

      override fun onSetFailure(error: String?) {
        listener.onWebRtcError("Failed to set remote offer: $error")
      }
    }, remoteSdp)
  }

  fun handleRemoteAnswer(sdpString: String) {
    val pc = synchronized(this) { peerConnection } ?: return
    val remoteSdp = SessionDescription(SessionDescription.Type.ANSWER, sdpString)
    pc.setRemoteDescription(object : SimpleSdpObserver() {
      override fun onSetSuccess() {
        flushPendingIceCandidates()
      }

      override fun onSetFailure(error: String?) {
        listener.onWebRtcError("Failed to set remote answer: $error")
      }
    }, remoteSdp)
  }

  fun addRemoteIceCandidate(sdpMid: String, sdpMLineIndex: Int, candidateStr: String) {
    val candidate = IceCandidate(sdpMid, sdpMLineIndex, candidateStr)
    val pc = synchronized(this) { peerConnection }
    synchronized(lock) {
      if (pc == null || !remoteDescriptionSet) {
        pendingRemoteIceCandidates.add(candidate)
        return
      }
    }
    pc?.addIceCandidate(candidate)
  }

  private fun flushPendingIceCandidates() {
    val pc = synchronized(this) { peerConnection } ?: return
    val toFlush: List<IceCandidate>
    synchronized(lock) {
      remoteDescriptionSet = true
      toFlush = pendingRemoteIceCandidates.toList()
      pendingRemoteIceCandidates.clear()
    }
    toFlush.forEach { pc.addIceCandidate(it) }
  }

  fun switchCamera(onDone: (Boolean) -> Unit) {
    val capturer = synchronized(this) { videoCapturer } ?: run {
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

  @Synchronized
  fun toggleMicrophone(): Boolean {
    isMicEnabled = !isMicEnabled
    localAudioTrack?.setEnabled(isMicEnabled && !isAudioInterrupted)
    emitLocalMediaState()
    return isMicEnabled
  }

  @Synchronized
  fun toggleCamera(): Boolean {
    isCameraEnabled = !isCameraEnabled
    localVideoTrack?.setEnabled(isCameraEnabled)
    val capturer = videoCapturer
    if (capturer != null) {
      if (isCameraEnabled && !pausedForBackground) {
        startCaptureSafely(capturer)
      } else {
        stopCaptureSafely(capturer)
      }
    }
    emitLocalMediaState()
    return isCameraEnabled
  }

  @Synchronized
  fun setAudioInterrupted(interrupted: Boolean) {
    isAudioInterrupted = interrupted
    localAudioTrack?.setEnabled(isMicEnabled && !isAudioInterrupted)
  }

  @Synchronized
  fun pauseCameraForBackground() {
    pausedForBackground = true
    videoCapturer?.let { stopCaptureSafely(it) }
  }

  @Synchronized
  fun resumeCameraForForeground() {
    pausedForBackground = false
    if (isCameraEnabled) {
      videoCapturer?.let { startCaptureSafely(it) }
    }
  }

  fun isMicEnabled(): Boolean = isMicEnabled
  fun isCameraEnabled(): Boolean = isCameraEnabled
  fun isFrontCamera(): Boolean = isFrontCamera

  fun getCallStats(onResult: (Map<String, Any?>) -> Unit) {
    val pc = synchronized(this) { peerConnection }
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

  @Synchronized
  fun resetMediaFlags() {
    isMicEnabled = true
    isCameraEnabled = true
    isAudioInterrupted = false
    pausedForBackground = false
  }

  @Synchronized
  fun stopCallAndReleaseMedia() {
    closePeerConnectionOnly()

    localSink?.let { sink -> localVideoTrack?.removeSink(sink) }
    localVideoTrack?.dispose()
    localVideoTrack = null

    val capturer = videoCapturer
    videoCapturer = null
    if (capturer != null) {
      stopCaptureSafely(capturer)
      try {
        capturer.dispose()
      } catch (_: Exception) {
      }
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

    try {
      localAudioTrack?.dispose()
    } catch (_: Exception) {
    }
    localAudioTrack = null

    try {
      localAudioSource?.dispose()
    } catch (_: Exception) {
    }
    localAudioSource = null

    isCapturerRunning = false
    pausedForBackground = false
  }

  @Synchronized
  fun closePeerConnectionOnly() {
    synchronized(lock) {
      remoteDescriptionSet = false
      pendingRemoteIceCandidates.clear()
    }
    remoteSink?.let { sink -> remoteVideoTrack?.removeSink(sink) }
    remoteVideoTrack = null
    listener.onRemoteVideoTrackReady(false)

    val pc = peerConnection
    peerConnection = null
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

  @Synchronized
  fun releaseAll() {
    stopCallAndReleaseMedia()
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

    try {
      eglBase.release()
    } catch (_: Exception) {
    }
  }

  private fun createCameraCapturer(enumerator: CameraEnumerator): Pair<CameraVideoCapturer, Boolean>? {
    val deviceNames = enumerator.deviceNames
    for (name in deviceNames) {
      if (enumerator.isFrontFacing(name)) {
        val capturer = enumerator.createCapturer(name, null)
        if (capturer != null) return Pair(capturer, true)
      }
    }
    for (name in deviceNames) {
      if (!enumerator.isFrontFacing(name)) {
        val capturer = enumerator.createCapturer(name, null)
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
    private const val STREAM_ID = "ARDAMS"
    private const val LOCAL_VIDEO_TRACK_ID = "ARDAMSv0"
    private const val LOCAL_AUDIO_TRACK_ID = "ARDAMSa0"

    // Customizable video capture parameters for local Wi-Fi P2P quality
    const val DEFAULT_VIDEO_WIDTH = 1280
    const val DEFAULT_VIDEO_HEIGHT = 720
    const val DEFAULT_VIDEO_FPS = 30
  }
}
