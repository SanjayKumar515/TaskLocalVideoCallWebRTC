package com.videocallapp.p2p

import android.os.Build
import org.java_websocket.client.WebSocketClient
import org.java_websocket.handshake.ServerHandshake
import org.json.JSONObject
import java.net.URI
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class LocalSignalingClient(
  private val listener: Listener,
) {
  interface Listener {
    fun onConnecting(ip: String, port: Int)
    fun onJoinedRoom(roomId: String, hostName: String, ip: String, port: Int)
    fun onDisconnected(reason: String, wasExpected: Boolean)
    fun onConnectionFailed(reason: String)
    fun onSignalingMessage(json: JSONObject)
  }

  private var client: WebSocketClient? = null
  private val manualClose = AtomicBoolean(false)
  private val joined = AtomicBoolean(false)
  private val lock = Any()

  private var lastIp: String = ""
  private var lastPort: Int = LocalSignalingServer.DEFAULT_PORT
  private var lastRoomId: String = ""

  fun isConnected(): Boolean = synchronized(lock) {
    client?.isOpen == true && joined.get()
  }

  fun hasLastHost(): Boolean = lastIp.isNotBlank()

  fun connect(ip: String, port: Int, roomId: String = "") {
    val cleanIp = ip.trim().substringBefore("%")
    if (cleanIp.isEmpty()) {
      listener.onConnectionFailed("Host IP address is required")
      return
    }

    disconnectInternal(isManual = true)

    lastIp = cleanIp
    lastPort = port
    lastRoomId = roomId.trim()
    manualClose.set(false)
    joined.set(false)

    listener.onConnecting(cleanIp, port)

    val uri = URI("ws", null, cleanIp, port, null, null, null)
    val deviceName = Build.MODEL ?: "Android Client"

    val wsClient = object : WebSocketClient(uri) {
      private fun isCurrent(): Boolean = synchronized(lock) { client === this }

      override fun onOpen(handshakedata: ServerHandshake?) {
        if (!isCurrent()) return
        send(SignalingJson.joinRoom(lastRoomId, deviceName))
      }

      override fun onMessage(message: String) {
        if (!isCurrent()) return
        try {
          val json = JSONObject(message)
          val type = json.optString("type")
          if (type == SignalingType.JOIN_ACK) {
            val accepted = json.optBoolean("accepted", false)
            val confirmedRoomId = json.optString("roomId", lastRoomId)
            val hostName = json.optString("hostName", "Host")
            val reason = json.optString("reason", "Rejected by host")
            if (accepted) {
              lastRoomId = confirmedRoomId
              joined.set(true)
              listener.onJoinedRoom(confirmedRoomId, hostName, cleanIp, port)
            } else {
              manualClose.set(true)
              listener.onConnectionFailed(reason)
              close(1000, reason)
            }
          } else {
            listener.onSignalingMessage(json)
          }
        } catch (e: Exception) {
          listener.onConnectionFailed("Invalid signaling message: ${e.message}")
        }
      }

      override fun onClose(code: Int, reason: String?, remote: Boolean) {
        if (!isCurrent()) return
        val wasManual = manualClose.get()
        val wasJoined = joined.getAndSet(false)
        val msg = reason?.takeIf { it.isNotBlank() }
          ?: if (remote) "Host closed connection" else "Disconnected from host"
        if (!wasJoined && !wasManual) {
          listener.onConnectionFailed(msg)
        } else {
          listener.onDisconnected(msg, wasManual)
        }
      }

      override fun onError(ex: Exception?) {
        if (!isCurrent()) return
        val msg = ex?.message ?: "WebSocket connection error"
        if (!joined.get() && !manualClose.get()) {
          listener.onConnectionFailed(msg)
        }
      }
    }

    wsClient.connectionLostTimeout = 5
    synchronized(lock) {
      client = wsClient
    }

    try {
      val connected = wsClient.connectBlocking(6, TimeUnit.SECONDS)
      if (!connected && !manualClose.get()) {
        disconnectInternal(isManual = true)
        listener.onConnectionFailed("Unable to reach $cleanIp:$port. Ensure both devices share the same Wi-Fi/hotspot.")
      }
    } catch (e: Exception) {
      if (!manualClose.get()) {
        listener.onConnectionFailed(e.message ?: "Connection failed")
      }
    }
  }

  fun reconnect(): Boolean {
    if (lastIp.isBlank()) return false
    connect(lastIp, lastPort, lastRoomId)
    return true
  }

  fun send(message: String): Boolean {
    val active = synchronized(lock) { client } ?: return false
    if (!active.isOpen) return false
    return try {
      active.send(message)
      true
    } catch (_: Exception) {
      false
    }
  }

  fun disconnect() {
    disconnectInternal(isManual = true)
  }

  private fun disconnectInternal(isManual: Boolean) {
    manualClose.set(isManual)
    joined.set(false)
    val existing: WebSocketClient?
    synchronized(lock) {
      existing = client
      client = null
    }
    try {
      existing?.closeBlocking()
    } catch (_: Exception) {
    }
  }
}
