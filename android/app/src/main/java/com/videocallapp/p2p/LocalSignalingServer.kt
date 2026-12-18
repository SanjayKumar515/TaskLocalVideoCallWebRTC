package com.videocallapp.p2p

import android.os.Build
import org.java_websocket.WebSocket
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.server.WebSocketServer
import org.json.JSONObject
import java.net.InetSocketAddress
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class LocalSignalingServer(
  private val listener: Listener,
) {
  interface Listener {
    fun onServerStarted(port: Int, roomId: String)
    fun onServerStopped()
    fun onServerError(message: String)
    fun onClientJoined(remoteIp: String, deviceName: String)
    fun onClientDisconnected(reason: String)
    fun onSignalingMessage(json: JSONObject)
  }

  private var server: WebSocketServer? = null
  private var activeClient: WebSocket? = null
  private var currentRoomId: String = ""
  private var currentPort: Int = DEFAULT_PORT
  private val running = AtomicBoolean(false)
  private val lock = Any()

  fun isRunning(): Boolean = running.get()

  fun getRoomId(): String = currentRoomId

  fun getPort(): Int = currentPort

  fun hasConnectedClient(): Boolean = synchronized(lock) {
    activeClient?.isOpen == true
  }

  fun start(port: Int = DEFAULT_PORT): Pair<Int, String> {
    synchronized(lock) {
      if (running.get() && server != null) {
        return Pair(currentPort, currentRoomId)
      }
    }

    val roomId = generateRoomId()
    val startLatch = CountDownLatch(1)
    var startFailure: Exception? = null

    val wsServer = object : WebSocketServer(InetSocketAddress(port)) {
      override fun onOpen(conn: WebSocket, handshake: ClientHandshake?) {
        // Client waits for JOIN_ROOM message before being accepted into room.
      }

      override fun onClose(conn: WebSocket, code: Int, reason: String?, remote: Boolean) {
        val wasActive = synchronized(lock) {
          if (activeClient === conn) {
            activeClient = null
            true
          } else {
            false
          }
        }
        if (wasActive) {
          val closeReason = if (!reason.isNullOrBlank()) {
            reason
          } else if (remote) {
            "Client disconnected"
          } else {
            "Connection closed"
          }
          listener.onClientDisconnected(closeReason)
        }
      }

      override fun onMessage(conn: WebSocket, message: String) {
        try {
          val json = JSONObject(message)
          val type = json.optString("type")
          if (type == SignalingType.JOIN_ROOM) {
            handleJoinRoom(conn, json)
          } else {
            val isAuthorized = synchronized(lock) { activeClient === conn }
            if (isAuthorized) {
              listener.onSignalingMessage(json)
            }
          }
        } catch (e: Exception) {
          listener.onServerError("Invalid signaling payload: ${e.message}")
        }
      }

      override fun onError(conn: WebSocket?, ex: Exception) {
        if (conn == null && startLatch.count > 0) {
          startFailure = ex
          startLatch.countDown()
          return
        }
        listener.onServerError(ex.message ?: "WebSocket server error")
      }

      override fun onStart() {
        running.set(true)
        startLatch.countDown()
      }
    }

    wsServer.isReuseAddr = true
    wsServer.connectionLostTimeout = 5

    synchronized(lock) {
      server = wsServer
      currentRoomId = roomId
      currentPort = port
    }

    wsServer.start()

    val started = startLatch.await(4, TimeUnit.SECONDS)
    if (!started || startFailure != null) {
      stop()
      throw IllegalStateException(
        startFailure?.message ?: "Timed out starting local signaling server on port $port"
      )
    }

    listener.onServerStarted(port, roomId)
    return Pair(port, roomId)
  }

  private fun handleJoinRoom(conn: WebSocket, json: JSONObject) {
    val requestedRoom = json.optString("roomId", "").trim()
    val deviceName = json.optString("deviceName", "Android Client").ifBlank { "Android Client" }

    // Allow exact case-insensitive match, or direct IP join when client omits roomId
    val roomMatches =
      requestedRoom.isEmpty() || requestedRoom.equals(currentRoomId, ignoreCase = true)

    if (!roomMatches) {
      conn.send(
        SignalingJson.joinAck(
          roomId = currentRoomId,
          accepted = false,
          hostName = Build.MODEL ?: "Host",
          reason = "Invalid Room ID ($requestedRoom)",
        )
      )
      conn.close(4001, "Invalid Room ID")
      return
    }

    val previousClient: WebSocket?
    synchronized(lock) {
      previousClient = activeClient
      activeClient = conn
    }
    if (previousClient != null && previousClient !== conn && previousClient.isOpen) {
      try {
        previousClient.close(1000, "Replaced by reconnecting client")
      } catch (_: Exception) {
      }
    }

    conn.send(
      SignalingJson.joinAck(
        roomId = currentRoomId,
        accepted = true,
        hostName = Build.MODEL ?: "Host",
      )
    )

    val remoteIp = conn.remoteSocketAddress?.address?.hostAddress ?: "unknown"
    listener.onClientJoined(remoteIp, deviceName)
  }

  fun send(message: String): Boolean {
    val client = synchronized(lock) { activeClient } ?: return false
    if (!client.isOpen) return false
    return try {
      client.send(message)
      true
    } catch (e: Exception) {
      listener.onServerError("Failed to send signaling message: ${e.message}")
      false
    }
  }

  fun stop() {
    val toStop: WebSocketServer?
    val clientToClose: WebSocket?
    synchronized(lock) {
      toStop = server
      clientToClose = activeClient
      server = null
      activeClient = null
      currentRoomId = ""
      running.set(false)
    }
    try {
      clientToClose?.close(1000, "Host server stopped")
    } catch (_: Exception) {
    }
    try {
      toStop?.stop(1000)
    } catch (_: Exception) {
    }
    listener.onServerStopped()
  }

  companion object {
    const val DEFAULT_PORT = 8888
    private const val ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

    fun generateRoomId(length: Int = 6): String {
      return (1..length)
        .map { ROOM_CHARS.random() }
        .joinToString("")
    }
  }
}
