# Connection Handling, Lifecycle Management & Known Limitations

This document summarizes the architectural decisions, connection recovery logic, Android lifecycle management, resource cleanup, and known connectivity limitations for **LANMeet P2P**.

---

## 1. Connection Handling & Signaling Decisions

### Embedded WebSocket Signaling (`LocalSignalingServer` & `LocalSignalingClient`)
- **Zero External Backend:** Device A (Host) runs `org.java_websocket.server.WebSocketServer` directly on Android (default port `8888`, `isReuseAddr = true`). Device B (Client) connects directly via `ws://<host-ip>:<port>`.
- **Room Validation:** Host generates a 6-character alphanumeric Room ID (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). Client sends `join_room` on WebSocket open; Host validates the Room ID and replies with `join_ack`. If a reconnecting client joins the same room while a stale socket is still open, Host cleanly replaces the stale socket.
- **Fast Disconnect Detection:** Both server and client configure `connectionLostTimeout = 5` seconds (WebSocket ping/pong heartbeat) so silent Wi-Fi drops are detected within seconds rather than hanging on OS TCP timeouts.

### Local Device Discovery (`NsdDiscoveryManager`)
- **Service Registration & Discovery:** Uses Android's `NsdManager` (`_p2pvideo._tcp.`) with a `WifiManager.MulticastLock` acquired during active registration/discovery so OEM Wi-Fi chipsets do not drop mDNS multicast packets.
- **Sequential Resolution Queue:** Android's `NsdManager.resolveService()` rejects concurrent calls (`FAILURE_ALREADY_ACTIVE`). `NsdDiscoveryManager` serializes resolution requests through an `ArrayDeque` queue.
- **IPv4-First Resolution:** Host embeds its primary local IPv4 address inside the NSD TXT `"ip"` attribute, and Client resolution prefers `Inet4Address` from `hostAddresses` / `host` before falling back to the TXT `"ip"` attribute — preventing IPv6 link-local (`fe80::...%wlan0`) addresses from breaking WebSocket URI connection.
- **Manual Fallback:** If mDNS multicast is blocked by a router, Client can always connect directly via Host IP, Port, and Room ID.

### Zero-STUN/TURN WebRTC (`WebRTCManager`)
- **Host ICE Candidates Only:** `PeerConnection.RTCConfiguration(emptyList())` configures WebRTC with no STUN or TURN servers, ensuring all ICE candidates and SRTP media remain strictly inside the local LAN or hotspot subnet.
- **ICE Candidate Buffering:** Remote ICE candidates arriving before `setRemoteDescription()` completes are buffered in `pendingRemoteIceCandidates` and flushed immediately after `onSetSuccess()`.

---

## 2. Lifecycle Management

### Network Disconnections & Reconnection
- **`NetworkMonitor`:** Registers a `ConnectivityManager.NetworkCallback` for `TRANSPORT_WIFI` and `TRANSPORT_ETHERNET` and inspects active non-cellular, non-tunnel IPv4 interfaces (supporting Mobile Hotspot hosts where upstream Wi-Fi client transport may not be reported).
- **Mid-Call Drop & Recovery:**
  - If Wi-Fi drops mid-call or the WebSocket closes unexpectedly, `P2PVideoCallController` transitions `CallState` to `RECONNECTING`.
  - In Client mode, `scheduleAutoReconnect()` schedules bounded exponential retries (`MAX_AUTO_RECONNECT_ATTEMPTS = 4`, 2s–6s delay) and exposes a manual **Retry Now** button on the call banner.
  - When the Client reconnects to the same room after a drop (`wasInCallBeforeDrop`), Host automatically prepares a fresh `PeerConnection` and auto-accepts the renegotiated `call_request` so audio/video resumes seamlessly.

### App Background / Foreground Transitions
- `useP2PCall.ts` subscribes to React Native `AppState`.
- On `"background"`, `handleAppStateChange("background")` pauses `CameraVideoCapturer` capture (preventing OS camera hardware eviction errors).
- On `"active"`, `handleAppStateChange("active")` resumes camera capture (if camera was enabled by the user) and re-checks runtime permissions and local network state.

### Device Permissions & Denial Recovery
- Runtime permissions cover `CAMERA`, `RECORD_AUDIO`, and (when enforced by Android 16/17+ OS) `ACCESS_LOCAL_NETWORK`.
- `PermissionsAndroid` detects `DENIED` vs. `NEVER_ASK_AGAIN`. When denied, `PermissionBanner` displays the missing permissions and provides **Allow** or **Settings** (`Settings.ACTION_APPLICATION_DETAILS_SETTINGS`). Returning from Android Settings refreshes permissions automatically.

### Audio Interruptions (`AudioFocusAndRoutingManager`)
- Acquires `AUDIOFOCUS_GAIN_TRANSIENT` (`USAGE_VOICE_COMMUNICATION`, `MODE_IN_COMMUNICATION`) and enables speakerphone by default for video calls.
- Listens to `AudioManager.OnAudioFocusChangeListener`: on `AUDIOFOCUS_LOSS` / `AUDIOFOCUS_LOSS_TRANSIENT` (e.g., incoming cellular phone call), local microphone audio is muted temporarily (`setAudioInterrupted(true)`) without overwriting the user's manual mute toggle, and restored on `AUDIOFOCUS_GAIN`.

---

## 3. Resource Management & Leak Prevention

- **Complete Call Teardown (`endCallInternal`):**
  1. Sends `end_call` to the remote peer.
  2. Releases `AudioFocus` and restores previous `AudioManager` mode & speakerphone state.
  3. Releases `WifiManager.WifiLock`.
  4. Closes and disposes `PeerConnection` before disposing `VideoTrack`, `AudioTrack`, `CameraVideoCapturer`, `SurfaceTextureHelper`, `VideoSource`, and `AudioSource`.
- **Activity Exit Cleanup (`MainActivity.onDestroy`):** Calls `P2PVideoCallController.cleanupAll()` when finishing, releasing `NsdManager`, WebSocket sockets, `NetworkMonitor`, `PeerConnectionFactory`, `JavaAudioDeviceModule`, and `EglBase`, and clears the controller singleton.
- **Native View & Listener Safety:**
  - `VideoRendererView` removes only its own `VideoSink` (`unregisterLocalSink` / `unregisterRemoteSink`) and releases `SurfaceViewRenderer` on detach/drop.
  - `P2PVideoCallBridge.subscribe()` returns a single unsubscribe callback removing all `NativeEventEmitter` subscriptions; `P2PVideoCallModule.invalidate()` unregisters its `EventSink`.

---

## 4. Known Limitations

1. **Same-Subnet & AP Isolation Requirement:** Because STUN/TURN servers are disallowed, both Android devices must reside on the same L2 network without router **AP/Client Isolation** (commonly enabled on corporate, campus, hotel, or public Wi-Fi). Personal home Wi-Fi or an Android Mobile Hotspot avoids this limitation.
2. **mDNS / NSD Multicast Filtering:** Certain routers or OEM battery-saver profiles drop mDNS multicast packets even with `MulticastLock` held. Manual IP + Port entry serves as the guaranteed fallback.
3. **Background Camera Restrictions (Android 14+):** Android pauses camera access for backgrounded apps unless running a foreground service (`foregroundServiceType="camera|microphone"`). This app intentionally pauses local camera capture when backgrounded and resumes on foreground.
4. **1-to-1 Room Scope:** Designed for two devices (1 Host + 1 Client) per session.
5. **Debug Signing Key on Test APK:** The provided `app-release.apk` uses the standard Android debug signing config for immediate QA installation; configure a production release keystore in `android/app/build.gradle` before store distribution.
