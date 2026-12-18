package com.videocallapp.p2p

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import org.json.JSONObject
import org.webrtc.IceCandidate
import org.webrtc.PeerConnection
import org.webrtc.SessionDescription
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

enum class P2PRole {
  NONE,
  HOST,
  CLIENT,
}

enum class CallState {
  IDLE,
  OUTGOING,
  INCOMING,
  CONNECTING,
  ACTIVE,
  RECONNECTING,
  ENDED,
  REJECTED,
  ERROR,
}

class P2PVideoCallController private constructor(
  private val appContext: Context,
) {
  interface EventSink {
    fun emit(eventName: String, params: Map<String, Any?>)
  }

  private val ioExecutor = Executors.newSingleThreadExecutor()
  private val signalingConnectExecutor = Executors.newSingleThreadExecutor()
  private val mainHandler = Handler(Looper.getMainLooper())
  private val listeners = mutableSetOf<EventSink>()

  private var role: P2PRole = P2PRole.NONE
  private var callState: CallState = CallState.IDLE
  private var currentRoomId: String = ""
  private var remotePeerName: String = ""
  private var remotePeerIp: String = ""
  private var wasInCallBeforeDrop = false
  private val autoReconnectScheduled = AtomicBoolean(false)
  private var reconnectAttempts = 0
  private var wifiLock: WifiManager.WifiLock? = null

  private val nsdManager = NsdDiscoveryManager(appContext, object : NsdDiscoveryManager.Listener {
    override fun onServiceRegistered(serviceName: String) {
      emitEvent(
        "onServerStateChanged",
        mapOf(
          "running" to server.isRunning(),
          "port" to server.getPort(),
          "roomId" to server.getRoomId(),
          "ip" to NsdDiscoveryManager.getLocalIpv4Addresses().firstOrNull().orEmpty(),
          "allIps" to NsdDiscoveryManager.getLocalIpv4Addresses(),
          "nsdServiceName" to serviceName,
        ),
      )
    }

    override fun onHostDiscovered(host: DiscoveredHost) {
      emitEvent(
        "onHostDiscovered",
        mapOf(
          "serviceName" to host.serviceName,
          "hostName" to host.hostName,
          "ip" to host.ip,
          "port" to host.port,
          "roomId" to host.roomId,
        ),
      )
    }

    override fun onHostLost(serviceName: String) {
      emitEvent("onHostLost", mapOf("serviceName" to serviceName))
    }

    override fun onDiscoveryStateChanged(isDiscovering: Boolean) {
      emitEvent("onDiscoveryStateChanged", mapOf("isDiscovering" to isDiscovering))
    }

    override fun onNsdError(message: String) {
      emitError("NSD_ERROR", message)
    }
  })

  private val audioManager = AudioFocusAndRoutingManager(
    appContext,
    object : AudioFocusAndRoutingManager.Listener {
      override fun onAudioInterruption(interrupted: Boolean, reason: String) {
        webRTC.setAudioInterrupted(interrupted)
        emitEvent(
          "onAudioInterruption",
          mapOf("interrupted" to interrupted, "reason" to reason),
        )
      }

      override fun onSpeakerStateChanged(enabled: Boolean) {
        emitLocalMedia()
      }
    },
  )

  private val webRTC: WebRTCManager = WebRTCManager(
    appContext,
    object : WebRTCManager.Listener {
      override fun onLocalIceCandidate(candidate: IceCandidate) {
        sendSignaling(
          SignalingJson.iceCandidate(
            roomId = currentRoomId,
            sdpMid = candidate.sdpMid,
            sdpMLineIndex = candidate.sdpMLineIndex,
            candidate = candidate.sdp,
          )
        )
      }

      override fun onLocalSdpCreated(sdp: SessionDescription) {
        val msg = if (sdp.type == SessionDescription.Type.OFFER) {
          SignalingJson.sdpOffer(currentRoomId, sdp.description)
        } else {
          SignalingJson.sdpAnswer(currentRoomId, sdp.description)
        }
        sendSignaling(msg)
      }

      override fun onIceConnectionStateChanged(state: PeerConnection.IceConnectionState) {
        when (state) {
          PeerConnection.IceConnectionState.CONNECTED,
          PeerConnection.IceConnectionState.COMPLETED -> {
            wasInCallBeforeDrop = false
            reconnectAttempts = 0
            updateCallState(CallState.ACTIVE, "P2P WebRTC media connected")
            if (isPeerConnected()) {
              sendSignaling(
                SignalingJson.peerMediaState(
                  currentRoomId,
                  webRTC.isMicEnabled(),
                  webRTC.isCameraEnabled(),
                )
              )
            }
          }
          PeerConnection.IceConnectionState.DISCONNECTED -> {
            if (callState == CallState.ACTIVE) {
              wasInCallBeforeDrop = true
              updateCallState(CallState.RECONNECTING, "Network connection unstable")
            }
          }
          PeerConnection.IceConnectionState.FAILED -> {
            if (callState == CallState.ACTIVE || callState == CallState.CONNECTING || callState == CallState.RECONNECTING) {
              wasInCallBeforeDrop = true
              updateCallState(CallState.RECONNECTING, "WebRTC ICE connection failed; awaiting reconnect")
              if (role == P2PRole.CLIENT) {
                scheduleAutoReconnect()
              }
            }
          }
          PeerConnection.IceConnectionState.CLOSED -> {
            if (callState != CallState.IDLE && callState != CallState.ENDED && callState != CallState.REJECTED) {
              updateCallState(CallState.ENDED, "Peer connection closed")
            }
          }
          else -> {}
        }
      }

      override fun onRemoteVideoTrackReady(available: Boolean) {
        emitEvent("onRemoteStreamChanged", mapOf("available" to available))
      }

      override fun onLocalMediaStateChanged(
        micEnabled: Boolean,
        cameraEnabled: Boolean,
        isFrontCamera: Boolean,
      ) {
        emitLocalMedia()
        if (isPeerConnected()) {
          sendSignaling(SignalingJson.peerMediaState(currentRoomId, micEnabled, cameraEnabled))
        }
      }

      override fun onWebRtcError(message: String) {
        emitError("WEBRTC_ERROR", message)
      }
    },
  )

  private val server = LocalSignalingServer(object : LocalSignalingServer.Listener {
    override fun onServerStarted(port: Int, roomId: String) {
      currentRoomId = roomId
      val ips = NsdDiscoveryManager.getLocalIpv4Addresses()
      emitEvent(
        "onServerStateChanged",
        mapOf(
          "running" to true,
          "port" to port,
          "roomId" to roomId,
          "ip" to (ips.firstOrNull() ?: ""),
          "allIps" to ips,
          "nsdServiceName" to "",
        ),
      )
      emitConnectionState("listening", "Server listening on port $port (Room $roomId)")
    }

    override fun onServerStopped() {
      emitEvent(
        "onServerStateChanged",
        mapOf(
          "running" to false,
          "port" to 0,
          "roomId" to "",
          "ip" to "",
          "allIps" to emptyList<String>(),
          "nsdServiceName" to "",
        ),
      )
      emitConnectionState("disconnected", "Local server stopped")
    }

    override fun onServerError(message: String) {
      emitError("SERVER_ERROR", message)
    }

    override fun onClientJoined(remoteIp: String, deviceName: String) {
      remotePeerIp = remoteIp
      remotePeerName = deviceName
      emitConnectionState(
        "connected",
        "Client $deviceName ($remoteIp) joined room $currentRoomId",
        mapOf("peerName" to deviceName, "peerIp" to remoteIp, "roomId" to currentRoomId),
      )
    }

    override fun onClientDisconnected(reason: String) {
      emitConnectionState("disconnected", reason)
      if (callState == CallState.ACTIVE || callState == CallState.CONNECTING || callState == CallState.OUTGOING) {
        wasInCallBeforeDrop = true
        updateCallState(CallState.RECONNECTING, "Client disconnected: $reason")
      } else if (callState == CallState.INCOMING) {
        updateCallState(CallState.ENDED, "Caller disconnected")
      }
    }

    override fun onSignalingMessage(json: JSONObject) {
      handleIncomingSignalingMessage(json)
    }
  })

  private val client = LocalSignalingClient(object : LocalSignalingClient.Listener {
    override fun onConnecting(ip: String, port: Int) {
      emitConnectionState("connecting", "Connecting to $ip:$port...")
    }

    override fun onJoinedRoom(roomId: String, hostName: String, ip: String, port: Int) {
      currentRoomId = roomId
      remotePeerName = hostName
      remotePeerIp = ip
      reconnectAttempts = 0
      autoReconnectScheduled.set(false)
      emitConnectionState(
        "connected",
        "Connected to $hostName ($ip:$port)",
        mapOf("peerName" to hostName, "peerIp" to ip, "port" to port, "roomId" to roomId),
      )
      // Automatically resume WebRTC call negotiation if client reconnected after network drop
      if (wasInCallBeforeDrop && callState == CallState.RECONNECTING) {
        ioExecutor.execute {
          try {
            webRTC.createPeerConnection()
            sendSignaling(SignalingJson.callRequest(currentRoomId, Build.MODEL ?: "Android Client"))
          } catch (e: Exception) {
            emitError("RECONNECT_ERROR", e.message ?: "Failed to renegotiate call")
          }
        }
      }
    }

    override fun onDisconnected(reason: String, wasExpected: Boolean) {
      if (wasExpected) {
        emitConnectionState("disconnected", reason)
      } else {
        emitConnectionState("reconnecting", "Unexpected disconnect: $reason")
        if (callState == CallState.ACTIVE || callState == CallState.CONNECTING || callState == CallState.OUTGOING) {
          wasInCallBeforeDrop = true
          updateCallState(CallState.RECONNECTING, "Connection lost: $reason")
        }
        scheduleAutoReconnect()
      }
    }

    override fun onConnectionFailed(reason: String) {
      emitConnectionState("failed", reason)
      if (callState == CallState.RECONNECTING) {
        scheduleAutoReconnect()
      }
    }

    override fun onSignalingMessage(json: JSONObject) {
      handleIncomingSignalingMessage(json)
    }
  })

  private val networkMonitor = NetworkMonitor(appContext, object : NetworkMonitor.Listener {
    override fun onNetworkChanged(
      isLocalNetworkAvailable: Boolean,
      transportType: String,
      localIp: String,
    ) {
      emitEvent(
        "onNetworkChanged",
        mapOf(
          "isConnected" to isLocalNetworkAvailable,
          "transportType" to transportType,
          "localIp" to localIp,
          "allIps" to NsdDiscoveryManager.getLocalIpv4Addresses(),
        ),
      )

      if (!isLocalNetworkAvailable && (callState == CallState.ACTIVE || callState == CallState.CONNECTING)) {
        wasInCallBeforeDrop = true
        updateCallState(CallState.RECONNECTING, "Local Wi-Fi network lost")
      } else if (isLocalNetworkAvailable && role == P2PRole.CLIENT && !client.isConnected() && client.hasLastHost() && wasInCallBeforeDrop) {
        scheduleAutoReconnect()
      }
    }
  })

  init {
    networkMonitor.start()
  }

  fun getWebRTCManager(): WebRTCManager = webRTC

  @Synchronized
  fun addListener(sink: EventSink) {
    listeners.add(sink)
  }

  @Synchronized
  fun removeListener(sink: EventSink) {
    listeners.remove(sink)
  }

  fun getNetworkSnapshot(): Map<String, Any?> {
    val (available, transport, ip) = networkMonitor.getCurrentStatus()
    return mapOf(
      "isConnected" to available,
      "transportType" to transport,
      "localIp" to ip,
      "allIps" to NsdDiscoveryManager.getLocalIpv4Addresses(),
    )
  }

  fun startLocalServer(port: Int, onResult: (Result<Map<String, Any?>>) -> Unit) {
    ioExecutor.execute {
      try {
        client.disconnect()
        role = P2PRole.HOST
        wasInCallBeforeDrop = false
        val (boundPort, roomId) = server.start(port)
        nsdManager.registerService(boundPort, roomId)
        val ips = NsdDiscoveryManager.getLocalIpv4Addresses()
        onResult(
          Result.success(
            mapOf(
              "port" to boundPort,
              "roomId" to roomId,
              "ip" to (ips.firstOrNull() ?: ""),
              "allIps" to ips,
            )
          )
        )
      } catch (e: Exception) {
        role = P2PRole.NONE
        onResult(Result.failure(e))
      }
    }
  }

  fun stopLocalServer(onDone: () -> Unit) {
    ioExecutor.execute {
      endCallInternal(notifyPeer = true, reason = "Host stopped server")
      nsdManager.unregisterService()
      server.stop()
      if (role == P2PRole.HOST) {
        role = P2PRole.NONE
      }
      currentRoomId = ""
      onDone()
    }
  }

  fun startDiscovery() {
    nsdManager.startDiscovery()
  }

  fun stopDiscovery() {
    nsdManager.stopDiscovery()
  }

  fun connectToHost(ip: String, port: Int, roomId: String, onDone: () -> Unit) {
    signalingConnectExecutor.execute {
      if (server.isRunning()) {
        nsdManager.unregisterService()
        server.stop()
      }
      role = P2PRole.CLIENT
      wasInCallBeforeDrop = false
      reconnectAttempts = 0
      client.connect(ip, port, roomId)
      onDone()
    }
  }

  fun disconnectFromHost(onDone: () -> Unit) {
    ioExecutor.execute {
      autoReconnectScheduled.set(false)
      wasInCallBeforeDrop = false
      endCallInternal(notifyPeer = true, reason = "Client disconnected")
      client.disconnect()
      if (role == P2PRole.CLIENT) {
        role = P2PRole.NONE
      }
      onDone()
    }
  }

  fun reconnectToHost(onResult: (Boolean) -> Unit) {
    signalingConnectExecutor.execute {
      if (role != P2PRole.CLIENT || !client.hasLastHost()) {
        onResult(false)
        return@execute
      }
      val ok = client.reconnect()
      onResult(ok)
    }
  }

  fun startLocalPreview(onResult: (Result<Unit>) -> Unit) {
    ioExecutor.execute {
      try {
        webRTC.startLocalMedia(includeAudio = false)
        onResult(Result.success(Unit))
      } catch (e: Exception) {
        onResult(Result.failure(e))
      }
    }
  }

  fun stopLocalPreview() {
    ioExecutor.execute {
      if (callState == CallState.IDLE || callState == CallState.ENDED || callState == CallState.REJECTED) {
        webRTC.stopCallAndReleaseMedia()
      }
    }
  }

  fun startVideoCall(onResult: (Result<Unit>) -> Unit) {
    ioExecutor.execute {
      try {
        if (!isPeerConnected()) {
          onResult(Result.failure(IllegalStateException("Not connected to a host/peer")))
          return@execute
        }
        if (callState == CallState.OUTGOING || callState == CallState.CONNECTING || callState == CallState.ACTIVE) {
          onResult(Result.success(Unit))
          return@execute
        }
        if (!hasPermission(Manifest.permission.RECORD_AUDIO)) {
          val msg = "Microphone permission is required for audio/video calls"
          emitError("PERMISSION_DENIED", msg)
          onResult(Result.failure(IllegalStateException(msg)))
          return@execute
        }
        wasInCallBeforeDrop = false
        acquireWifiLock()
        webRTC.resetMediaFlags()
        webRTC.startLocalMedia(includeAudio = true)
        updateCallState(CallState.OUTGOING, "Calling $remotePeerName...")
        val sent = sendSignaling(
          SignalingJson.callRequest(currentRoomId, Build.MODEL ?: "Android Device")
        )
        if (!sent) {
          updateCallState(CallState.ERROR, "Failed to send call request")
          onResult(Result.failure(IllegalStateException("Signaling socket is not open")))
          return@execute
        }
        onResult(Result.success(Unit))
      } catch (e: Exception) {
        updateCallState(CallState.ERROR, e.message ?: "Failed to start call")
        onResult(Result.failure(e))
      }
    }
  }

  fun acceptCall(onResult: (Result<Unit>) -> Unit) {
    ioExecutor.execute {
      try {
        if (callState == CallState.CONNECTING || callState == CallState.ACTIVE) {
          onResult(Result.success(Unit))
          return@execute
        }
        if (!hasPermission(Manifest.permission.RECORD_AUDIO)) {
          val msg = "Microphone permission is required to accept calls"
          emitError("PERMISSION_DENIED", msg)
          onResult(Result.failure(IllegalStateException(msg)))
          return@execute
        }
        wasInCallBeforeDrop = false
        acquireWifiLock()
        webRTC.resetMediaFlags()
        audioManager.acquireForCall(defaultSpeaker = true)
        webRTC.createPeerConnection()
        updateCallState(CallState.CONNECTING, "Accepting call, negotiating WebRTC...")
        sendSignaling(SignalingJson.callAccept(currentRoomId))
        onResult(Result.success(Unit))
      } catch (e: Exception) {
        updateCallState(CallState.ERROR, e.message ?: "Failed to accept call")
        onResult(Result.failure(e))
      }
    }
  }

  fun rejectCall() {
    ioExecutor.execute {
      sendSignaling(SignalingJson.callReject(currentRoomId, "Call declined by host"))
      wasInCallBeforeDrop = false
      updateCallState(CallState.REJECTED, "Call rejected")
    }
  }

  fun endCall() {
    ioExecutor.execute {
      wasInCallBeforeDrop = false
      endCallInternal(notifyPeer = true, reason = "Call ended by user")
    }
  }

  fun switchCamera(onDone: (Boolean) -> Unit) {
    webRTC.switchCamera(onDone)
  }

  fun toggleMicrophone(): Boolean {
    return webRTC.toggleMicrophone()
  }

  fun toggleCamera(): Boolean {
    return webRTC.toggleCamera()
  }

  fun toggleSpeaker(): Boolean {
    return audioManager.toggleSpeaker()
  }

  fun getCallStats(onResult: (Map<String, Any?>) -> Unit) {
    webRTC.getCallStats(onResult)
  }

  fun handleAppStateChange(state: String) {
    ioExecutor.execute {
      if (state == "background") {
        webRTC.pauseCameraForBackground()
      } else if (state == "active") {
        webRTC.resumeCameraForForeground()
      }
    }
  }

  fun cleanupSession() {
    ioExecutor.execute {
      autoReconnectScheduled.set(false)
      wasInCallBeforeDrop = false
      endCallInternal(notifyPeer = true, reason = "App closed", targetState = CallState.IDLE)
      nsdManager.release()
      client.disconnect()
      server.stop()
      role = P2PRole.NONE
      currentRoomId = ""
    }
  }

  fun cleanupAll() {
    synchronized(Companion) {
      if (instance === this) {
        instance = null
      }
    }
    ioExecutor.execute {
      autoReconnectScheduled.set(false)
      wasInCallBeforeDrop = false
      endCallInternal(notifyPeer = true, reason = "App closed")
      nsdManager.release()
      client.disconnect()
      server.stop()
      networkMonitor.stop()
      webRTC.releaseAll()
    }
  }

  private fun hasPermission(permission: String): Boolean {
    return ContextCompat.checkSelfPermission(appContext, permission) == PackageManager.PERMISSION_GRANTED
  }

  private fun handleIncomingSignalingMessage(json: JSONObject) {
    when (json.optString("type")) {
      SignalingType.CALL_REQUEST -> {
        val callerName = json.optString("callerName", "Client").ifBlank { "Client" }
        remotePeerName = callerName
        // If Host was already in RECONNECTING state (auto-recovery after Wi-Fi drop), auto-accept
        if (wasInCallBeforeDrop && callState == CallState.RECONNECTING) {
          acceptCall {}
        } else {
          updateCallState(CallState.INCOMING, "Incoming call from $callerName")
          emitEvent(
            "onIncomingCall",
            mapOf(
              "roomId" to currentRoomId,
              "callerName" to callerName,
              "remoteIp" to remotePeerIp,
            ),
          )
        }
      }

      SignalingType.CALL_ACCEPT -> {
        ioExecutor.execute {
          try {
            audioManager.acquireForCall(defaultSpeaker = true)
            webRTC.createPeerConnection()
            updateCallState(CallState.CONNECTING, "Host accepted; sending SDP offer...")
            webRTC.createOffer()
          } catch (e: Exception) {
            updateCallState(CallState.ERROR, e.message ?: "Failed to negotiate call")
          }
        }
      }

      SignalingType.CALL_REJECT -> {
        val reason = json.optString("reason", "Call declined")
        wasInCallBeforeDrop = false
        endCallInternal(notifyPeer = false, reason = reason, targetState = CallState.REJECTED)
      }

      SignalingType.SDP_OFFER -> {
        val sdp = json.optString("sdp")
        if (sdp.isNotEmpty()) {
          ioExecutor.execute {
            webRTC.handleRemoteOffer(sdp)
          }
        }
      }

      SignalingType.SDP_ANSWER -> {
        val sdp = json.optString("sdp")
        if (sdp.isNotEmpty()) {
          ioExecutor.execute {
            webRTC.handleRemoteAnswer(sdp)
          }
        }
      }

      SignalingType.ICE_CANDIDATE -> {
        val sdpMid = json.optString("sdpMid", "")
        val sdpMLineIndex = json.optInt("sdpMLineIndex", 0)
        val candidate = json.optString("candidate", "")
        if (candidate.isNotEmpty()) {
          webRTC.addRemoteIceCandidate(sdpMid, sdpMLineIndex, candidate)
        }
      }

      SignalingType.END_CALL -> {
        val reason = json.optString("reason", "Remote peer ended the call")
        ioExecutor.execute {
          wasInCallBeforeDrop = false
          endCallInternal(notifyPeer = false, reason = reason, targetState = CallState.ENDED)
        }
      }

      SignalingType.PEER_MEDIA_STATE -> {
        emitEvent(
          "onRemoteMediaStateChanged",
          mapOf(
            "micEnabled" to json.optBoolean("micEnabled", true),
            "cameraEnabled" to json.optBoolean("cameraEnabled", true),
          ),
        )
      }
    }
  }

  private fun endCallInternal(
    notifyPeer: Boolean,
    reason: String,
    targetState: CallState = CallState.ENDED,
  ) {
    val hadCall = callState != CallState.IDLE && callState != targetState
    if (hadCall) {
      updateCallState(targetState, reason)
    }
    if (notifyPeer && isPeerConnected()) {
      sendSignaling(SignalingJson.endCall(currentRoomId, reason))
    }
    audioManager.release()
    releaseWifiLock()
    webRTC.stopCallAndReleaseMedia()
    webRTC.resetMediaFlags()
  }

  @Suppress("DEPRECATION")
  private fun acquireWifiLock() {
    try {
      if (wifiLock == null) {
        val wm = appContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          WifiManager.WIFI_MODE_FULL_LOW_LATENCY
        } else {
          WifiManager.WIFI_MODE_FULL_HIGH_PERF
        }
        wifiLock = wm?.createWifiLock(mode, "p2p_video_call_lock")?.apply {
          setReferenceCounted(false)
        }
      }
      if (wifiLock?.isHeld == false) {
        wifiLock?.acquire()
      }
    } catch (_: Exception) {
    }
  }

  private fun releaseWifiLock() {
    try {
      if (wifiLock?.isHeld == true) {
        wifiLock?.release()
      }
    } catch (_: Exception) {
    }
  }

  private fun scheduleAutoReconnect() {
    if (role != P2PRole.CLIENT || !client.hasLastHost()) return
    if (reconnectAttempts >= MAX_AUTO_RECONNECT_ATTEMPTS) {
      updateCallState(CallState.ENDED, "Reconnect attempts exhausted")
      emitConnectionState("failed", "Unable to reconnect after $MAX_AUTO_RECONNECT_ATTEMPTS attempts")
      return
    }
    if (!autoReconnectScheduled.compareAndSet(false, true)) return

    reconnectAttempts += 1
    val delayMs = (reconnectAttempts * 2000L).coerceAtMost(6000L)
    emitConnectionState(
      "reconnecting",
      "Reconnecting (attempt $reconnectAttempts/$MAX_AUTO_RECONNECT_ATTEMPTS)...",
    )
    mainHandler.postDelayed({
      autoReconnectScheduled.set(false)
      signalingConnectExecutor.execute {
        if (role == P2PRole.CLIENT && !client.isConnected() && client.hasLastHost()) {
          client.reconnect()
        }
      }
    }, delayMs)
  }

  private fun isPeerConnected(): Boolean = when (role) {
    P2PRole.HOST -> server.hasConnectedClient()
    P2PRole.CLIENT -> client.isConnected()
    P2PRole.NONE -> false
  }

  private fun sendSignaling(message: String): Boolean = when (role) {
    P2PRole.HOST -> server.send(message)
    P2PRole.CLIENT -> client.send(message)
    P2PRole.NONE -> false
  }

  private fun updateCallState(newState: CallState, reason: String) {
    callState = newState
    emitEvent(
      "onCallStateChanged",
      mapOf(
        "state" to newState.name.lowercase(),
        "reason" to reason,
        "roomId" to currentRoomId,
        "peerName" to remotePeerName,
      ),
    )
  }

  private fun emitConnectionState(
    status: String,
    message: String,
    extra: Map<String, Any?> = emptyMap(),
  ) {
    val payload = mutableMapOf<String, Any?>(
      "status" to status,
      "message" to message,
      "role" to role.name.lowercase(),
    )
    payload.putAll(extra)
    emitEvent("onConnectionStateChanged", payload)
  }

  private fun emitLocalMedia() {
    emitEvent(
      "onLocalMediaStateChanged",
      mapOf(
        "micEnabled" to webRTC.isMicEnabled(),
        "cameraEnabled" to webRTC.isCameraEnabled(),
        "isFrontCamera" to webRTC.isFrontCamera(),
        "speakerEnabled" to audioManager.isSpeakerEnabled(),
      ),
    )
  }

  private fun emitError(code: String, message: String) {
    emitEvent("onError", mapOf("code" to code, "message" to message))
  }

  private fun emitEvent(eventName: String, params: Map<String, Any?>) {
    val snapshot = synchronized(this) { listeners.toList() }
    snapshot.forEach { it.emit(eventName, params) }
  }

  companion object {
    private const val MAX_AUTO_RECONNECT_ATTEMPTS = 4

    @Volatile
    private var instance: P2PVideoCallController? = null

    fun getInstance(context: Context): P2PVideoCallController {
      return instance ?: synchronized(this) {
        instance ?: P2PVideoCallController(context.applicationContext).also { instance = it }
      }
    }
  }
}
