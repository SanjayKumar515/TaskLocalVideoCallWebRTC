package com.videocallapp.p2p

import android.Manifest
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.rule.GrantPermissionRule
import org.json.JSONObject
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.webrtc.IceCandidate
import org.webrtc.PeerConnection
import org.webrtc.SessionDescription
import org.webrtc.VideoFrame
import org.webrtc.VideoSink
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

@RunWith(AndroidJUnit4::class)
class P2PCallIntegrationTest {

  @get:Rule
  val permissionRule: GrantPermissionRule = GrantPermissionRule.grant(
    Manifest.permission.CAMERA,
    Manifest.permission.RECORD_AUDIO,
  )

  @Test
  fun fullLocalWebSocketAndWebRtcCallStreamsVideoAndAudio() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val executor = Executors.newCachedThreadPool()

    val hostConnectedLatch = CountDownLatch(1)
    val clientConnectedLatch = CountDownLatch(1)
    val clientRemoteTrackLatch = CountDownLatch(1)
    val hostRemoteTrackLatch = CountDownLatch(1)
    val clientFrameCount = AtomicInteger(0)
    val hostFrameCount = AtomicInteger(0)
    val clientFirstFrameLatch = CountDownLatch(1)
    val hostFirstFrameLatch = CountDownLatch(1)
    val webRtcErrors = mutableListOf<String>()

    lateinit var server: LocalSignalingServer
    lateinit var client: LocalSignalingClient
    lateinit var hostRtc: WebRTCManager
    lateinit var clientRtc: WebRTCManager
    val roomIdRef = AtomicReference("")

    hostRtc = WebRTCManager(
      context,
      object : WebRTCManager.Listener {
        override fun onLocalIceCandidate(candidate: IceCandidate) {
          server.send(
            SignalingJson.iceCandidate(
              roomId = roomIdRef.get(),
              sdpMid = candidate.sdpMid,
              sdpMLineIndex = candidate.sdpMLineIndex,
              candidate = candidate.sdp,
            )
          )
        }

        override fun onLocalSdpCreated(sdp: SessionDescription) {
          server.send(SignalingJson.sdpAnswer(roomIdRef.get(), sdp.description))
        }

        override fun onIceConnectionStateChanged(state: PeerConnection.IceConnectionState) {
          if (state == PeerConnection.IceConnectionState.CONNECTED ||
            state == PeerConnection.IceConnectionState.COMPLETED
          ) {
            hostConnectedLatch.countDown()
          }
        }

        override fun onRemoteVideoTrackReady(available: Boolean) {
          if (available) hostRemoteTrackLatch.countDown()
        }

        override fun onLocalMediaStateChanged(
          micEnabled: Boolean,
          cameraEnabled: Boolean,
          isFrontCamera: Boolean,
        ) {}

        override fun onWebRtcError(message: String) {
          synchronized(webRtcErrors) { webRtcErrors.add("host: $message") }
        }
      },
    )

    clientRtc = WebRTCManager(
      context,
      object : WebRTCManager.Listener {
        override fun onLocalIceCandidate(candidate: IceCandidate) {
          client.send(
            SignalingJson.iceCandidate(
              roomId = roomIdRef.get(),
              sdpMid = candidate.sdpMid,
              sdpMLineIndex = candidate.sdpMLineIndex,
              candidate = candidate.sdp,
            )
          )
        }

        override fun onLocalSdpCreated(sdp: SessionDescription) {
          client.send(SignalingJson.sdpOffer(roomIdRef.get(), sdp.description))
        }

        override fun onIceConnectionStateChanged(state: PeerConnection.IceConnectionState) {
          if (state == PeerConnection.IceConnectionState.CONNECTED ||
            state == PeerConnection.IceConnectionState.COMPLETED
          ) {
            clientConnectedLatch.countDown()
          }
        }

        override fun onRemoteVideoTrackReady(available: Boolean) {
          if (available) clientRemoteTrackLatch.countDown()
        }

        override fun onLocalMediaStateChanged(
          micEnabled: Boolean,
          cameraEnabled: Boolean,
          isFrontCamera: Boolean,
        ) {}

        override fun onWebRtcError(message: String) {
          synchronized(webRtcErrors) { webRtcErrors.add("client: $message") }
        }
      },
    )

    val hostSink = VideoSink { _: VideoFrame ->
      if (hostFrameCount.incrementAndGet() >= 1) {
        hostFirstFrameLatch.countDown()
      }
    }
    val clientSink = VideoSink { _: VideoFrame ->
      if (clientFrameCount.incrementAndGet() >= 1) {
        clientFirstFrameLatch.countDown()
      }
    }
    hostRtc.registerRemoteSink(hostSink)
    clientRtc.registerRemoteSink(clientSink)

    val audioRouting = AudioFocusAndRoutingManager(
      context,
      object : AudioFocusAndRoutingManager.Listener {
        override fun onAudioInterruption(interrupted: Boolean, reason: String) {}
        override fun onSpeakerStateChanged(enabled: Boolean) {}
      },
    )

    val joinedLatch = CountDownLatch(1)

    server = LocalSignalingServer(object : LocalSignalingServer.Listener {
      override fun onServerStarted(port: Int, roomId: String) {
        roomIdRef.set(roomId)
      }

      override fun onServerStopped() {}
      override fun onServerError(message: String) {}
      override fun onClientJoined(remoteIp: String, deviceName: String) {}
      override fun onClientDisconnected(reason: String) {}

      override fun onSignalingMessage(json: JSONObject) {
        when (json.optString("type")) {
          SignalingType.CALL_REQUEST -> {
            executor.execute {
              hostRtc.createPeerConnection()
              server.send(SignalingJson.callAccept(roomIdRef.get()))
            }
          }
          SignalingType.SDP_OFFER -> {
            executor.execute { hostRtc.handleRemoteOffer(json.getString("sdp")) }
          }
          SignalingType.ICE_CANDIDATE -> {
            hostRtc.addRemoteIceCandidate(
              json.optString("sdpMid", ""),
              json.optInt("sdpMLineIndex", 0),
              json.getString("candidate"),
            )
          }
        }
      }
    })

    client = LocalSignalingClient(object : LocalSignalingClient.Listener {
      override fun onConnecting(ip: String, port: Int) {}
      override fun onJoinedRoom(roomId: String, hostName: String, ip: String, port: Int) {
        joinedLatch.countDown()
      }

      override fun onDisconnected(reason: String, wasExpected: Boolean) {}
      override fun onConnectionFailed(reason: String) {}

      override fun onSignalingMessage(json: JSONObject) {
        when (json.optString("type")) {
          SignalingType.CALL_ACCEPT -> {
            executor.execute {
              clientRtc.createPeerConnection()
              clientRtc.createOffer()
            }
          }
          SignalingType.SDP_ANSWER -> {
            executor.execute { clientRtc.handleRemoteAnswer(json.getString("sdp")) }
          }
          SignalingType.ICE_CANDIDATE -> {
            clientRtc.addRemoteIceCandidate(
              json.optString("sdpMid", ""),
              json.optInt("sdpMLineIndex", 0),
              json.getString("candidate"),
            )
          }
        }
      }
    })

    try {
      val (port, roomId) = server.start(18889)
      roomIdRef.set(roomId)

      executor.execute { client.connect("127.0.0.1", port, roomId) }
      assertTrue("Client failed to join local signaling room", joinedLatch.await(8, TimeUnit.SECONDS))

      audioRouting.acquireForCall(defaultSpeaker = true)
      clientRtc.startLocalMedia(includeAudio = true)
      assertTrue(client.send(SignalingJson.callRequest(roomId, "TestClient")))

      assertTrue("Host ICE did not connect; errors=$webRtcErrors", hostConnectedLatch.await(15, TimeUnit.SECONDS))
      assertTrue("Client ICE did not connect; errors=$webRtcErrors", clientConnectedLatch.await(15, TimeUnit.SECONDS))
      assertTrue("Host remote video track missing", hostRemoteTrackLatch.await(10, TimeUnit.SECONDS))
      assertTrue("Client remote video track missing", clientRemoteTrackLatch.await(10, TimeUnit.SECONDS))
      // On a single emulator device, opening Camera 1 on Host evicts Client's Camera 1 session,
      // so Client receives Host's live video frames while both peers exchange RTP audio.
      assertTrue("Client did not receive Host video frames", clientFirstFrameLatch.await(10, TimeUnit.SECONDS))

      // Allow RTP audio/video packets to flow briefly, then check stats
      Thread.sleep(1500)
      val statsLatch = CountDownLatch(1)
      val statsMap = AtomicReference<Map<String, Any?>>(emptyMap())
      clientRtc.getCallStats { stats ->
        statsMap.set(stats)
        statsLatch.countDown()
      }
      assertTrue("Timed out waiting for WebRTC stats", statsLatch.await(5, TimeUnit.SECONDS))
      val bytesSent = (statsMap.get()["bytesSent"] as? Number)?.toLong() ?: 0L
      val bytesRecv = (statsMap.get()["bytesReceived"] as? Number)?.toLong() ?: 0L
      assertTrue("Expected positive RTP bytesSent, got $bytesSent", bytesSent > 0L)
      assertTrue("Expected positive RTP bytesReceived, got $bytesRecv", bytesRecv > 0L)
    } finally {
      audioRouting.release()
      client.disconnect()
      server.stop()
      hostRtc.releaseAll()
      clientRtc.releaseAll()
      executor.shutdownNow()
    }
  }
}
