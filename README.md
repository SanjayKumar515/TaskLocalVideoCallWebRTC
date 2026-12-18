# LANMeet P2P — Local Peer-to-Peer Android Video Calling App

A **100% local, zero-cloud** peer-to-peer video and audio calling application for **Android** built with **React Native (TypeScript)** and **Native Android (Kotlin)**. Two Android devices on the same Wi-Fi network or mobile hotspot can discover each other, exchange WebRTC signaling directly through an embedded local WebSocket server, and stream real-time two-way audio and video without Firebase, Supabase, STUN, TURN, or any external server.

---

## 1. Architecture & Signaling Flow

### High-Level Architecture

```mermaid
flowchart LR
    subgraph Host["Device A — Host (Server)"]
        RN_H["React Native UI (TypeScript)"]
        MOD_H["P2PVideoCallModule + VideoRendererView"]
        CTRL_H["P2PVideoCallController"]
        WS_S["LocalSignalingServer (Java-WebSocket :8888)"]
        NSD_H["NsdDiscoveryManager (_p2pvideo._tcp.)"]
        RTC_H["WebRTCManager (Camera2 + JavaAudioDeviceModule)"]
        RN_H <--> MOD_H <--> CTRL_H
        CTRL_H <--> WS_S
        CTRL_H <--> NSD_H
        CTRL_H <--> RTC_H
    end

    subgraph Client["Device B — Client (User)"]
        RN_C["React Native UI (TypeScript)"]
        MOD_C["P2PVideoCallModule + VideoRendererView"]
        CTRL_C["P2PVideoCallController"]
        WS_C["LocalSignalingClient (Java-WebSocket)"]
        NSD_C["NsdDiscoveryManager (mDNS Resolver)"]
        RTC_C["WebRTCManager (Camera2 + JavaAudioDeviceModule)"]
        RN_C <--> MOD_C <--> CTRL_C
        CTRL_C <--> WS_C
        CTRL_C <--> NSD_C
        CTRL_C <--> RTC_C
    end

    NSD_H -. "mDNS Broadcast (LAN)" .-> NSD_C
    WS_C <== "ws://<Host-IP>:8888 (JSON Signaling)" ==> WS_S
    RTC_C <== "Direct P2P SRTP Audio/Video (Host ICE Candidates)" ==> RTC_H
```

### Call & WebRTC Signaling Sequence

```mermaid
sequenceDiagram
    participant Host as Device A (Host)
    participant NSD as Android NSD (mDNS)
    participant Client as Device B (Client)

    Host->>Host: startLocalServer(8888) -> generates Room ID
    Host->>NSD: registerService(_p2pvideo._tcp, port, roomId)
    Client->>NSD: startDiscovery()
    NSD-->>Client: onHostDiscovered(ip, port, roomId)

    Client->>Host: WebSocket Connect + join_room(roomId, deviceName)
    Host-->>Client: join_ack(accepted: true)

    Client->>Host: call_request(roomId, callerName)
    Note over Host: IncomingCallModal shown
    Host-->>Client: call_accept(roomId)

    Client->>Client: createOffer() -> setLocalDescription
    Client->>Host: sdp_offer(sdp)
    Host->>Host: setRemoteDescription -> createAnswer()
    Host-->>Client: sdp_answer(sdp)

    Client->>Host: ice_candidate (host candidates)
    Host-->>Client: ice_candidate (host candidates)

    Note over Host,Client: Direct P2P WebRTC Audio & Video Streams Connected

    Client->>Host: peer_media_state(micEnabled, cameraEnabled)
    Host->>Client: end_call(reason)
    Note over Host,Client: Both devices release Camera, AudioFocus & PeerConnection
```

---

## 2. Project Structure

```text
android/app/src/main/java/com/videocallapp/
├── MainActivity.kt
├── MainApplication.kt                     # Registers P2PVideoCallPackage
└── p2p/
    ├── AudioFocusAndRoutingManager.kt     # MODE_IN_COMMUNICATION, speakerphone, audio focus interruptions
    ├── LocalSignalingClient.kt            # WebSocket client with reconnect & disconnect classification
    ├── LocalSignalingServer.kt            # Embedded WebSocket server + 6-char Room ID generation
    ├── NetworkMonitor.kt                  # ConnectivityManager Wi-Fi / LAN state monitoring
    ├── NsdDiscoveryManager.kt             # Android NSD registration/discovery + MulticastLock
    ├── P2PVideoCallController.kt          # Central state machine & lifecycle coordinator
    ├── P2PVideoCallModule.kt              # React Native NativeModule bridge
    ├── P2PVideoCallPackage.kt             # ReactPackage registering module + view manager
    ├── SignalingModels.kt                 # JSON signaling message builders
    ├── VideoRendererView.kt               # SurfaceViewRenderer wrapper with lifecycle-safe sinks
    ├── VideoRendererViewManager.kt        # React Native ViewManager (P2PVideoRendererView)
    └── WebRTCManager.kt                   # PeerConnectionFactory, Camera2 capturer, ICE & SDP handling

src/
├── components/
│   ├── DiagnosticsModal.tsx               # Real-time native event & signaling log viewer
│   ├── Icons.tsx                          # Pure RN geometric UI & call control icons
│   ├── IncomingCallModal.tsx              # Host incoming call overlay (Accept / Decline)
│   ├── PermissionBanner.tsx               # Camera/Mic/Local Network denial + Settings prompt
│   ├── QuickGuideModal.tsx                # 3-step LAN setup guide modal
│   ├── StatusHeader.tsx                   # Header brand mark, network & connection status
│   ├── ToastBanner.tsx                    # Action feedback toast pill
│   └── VideoRenderer.tsx                  # Typed RN wrapper for P2PVideoRendererView
├── hooks/
│   └── useP2PCall.ts                      # AppState, permission, stats, timer & event hook
├── native/
│   └── P2PVideoCallBridge.ts              # Typed NativeModules.P2PVideoCall & EventEmitter wrapper
├── screens/
│   ├── ActiveCallScreen.tsx               # Remote video, draggable tap-to-swap PiP, stats & controls
│   ├── ClientScreen.tsx                   # NSD discovery, manual IP/Port/Room connect, Start Call
│   ├── HomeScreen.tsx                     # Host/Client role cards & network bar
│   └── HostScreen.tsx                     # Server controls, Room ID/IP card, preview
├── theme/
│   └── colors.ts                          # Centralized dark UI palette
├── types/
│   └── p2p.ts                             # TypeScript domain types
└── utils/
    └── permissions.ts                     # Camera, Microphone & ACCESS_LOCAL_NETWORK helpers

docs/
└── CONNECTION_AND_LIFECYCLE.md            # Detailed connection, lifecycle & limitations notes
```

---

## 3. Exposed Native Methods & Events

### Native Methods (`P2PVideoCall`)
- `startLocalServer(port?)` — Starts embedded WebSocket server, registers NSD service, returns `{ ip, port, roomId, allIps }`.
- `stopLocalServer()` — Ends active call, unregisters NSD service, stops WebSocket server.
- `startDiscovery()` / `stopDiscovery()` — Starts/stops Android NSD discovery (`_p2pvideo._tcp.`).
- `connectToHost(ip, port, roomId?)` — Connects Client WebSocket to Host and sends `join_room`.
- `disconnectFromHost()` / `reconnectToHost()` — Clean disconnect or manual reconnect to last Host.
- `startLocalPreview()` / `stopLocalPreview()` — Starts/stops local Camera2 preview in lobby.
- `startVideoCall()` — Client sends `call_request` to Host.
- `acceptCall()` / `rejectCall()` — Host accepts (initializes WebRTC) or declines incoming call.
- `endCall()` — Terminates call on both peers and releases camera, audio focus, and WebRTC resources.
- `switchCamera()` — Switches between front and rear cameras via `CameraVideoCapturer`.
- `toggleMicrophone()` / `toggleCamera()` / `toggleSpeaker()` — Controls audio mute, camera capture/track, and speakerphone routing.
- `getCallStats()` — Polls `PeerConnection.getStats()` for RTT latency, resolution, FPS, bitrate, packet loss, and host ICE candidate IPs.
- `copyToClipboard(text)` — Copies Room ID or Host IP to Android clipboard.
- `handleAppStateChange(state)` — Pauses/resumes camera capture on background/foreground transitions.
- `checkPermissions()` / `openAppSettings()` — Checks Camera/Mic/Local Network permissions and launches Android App Settings.

### Native Events
`onServerStateChanged`, `onHostDiscovered`, `onHostLost`, `onDiscoveryStateChanged`, `onConnectionStateChanged`, `onIncomingCall`, `onCallStateChanged`, `onLocalMediaStateChanged`, `onRemoteMediaStateChanged`, `onRemoteStreamChanged`, `onAudioInterruption`, `onNetworkChanged`, `onError`.

---

## 4. Dependencies Used

### JavaScript / React Native
- `react` (`19.3.0`) & `react-native` (`0.89.1`)
- `react-native-safe-area-context` (`^5.5.2`)

### Native Android (Gradle / Maven Central)
- `io.getstream:stream-webrtc-android:1.3.10` — Native Android WebRTC (`org.webrtc.*`: `PeerConnectionFactory`, `Camera2Enumerator`, `JavaAudioDeviceModule`, `SurfaceViewRenderer`, hardware H.264/VP8 codecs).
- `org.java-websocket:Java-WebSocket:1.6.0` — Lightweight embedded WebSocket server (`WebSocketServer`) and client (`WebSocketClient`) with ping/pong connection-loss detection.

---

## 5. Setup & Running Instructions

### Prerequisites
- Node.js `>= 22.11.0`
- JDK 17+ (or Android Studio JBR)
- Android SDK (`compileSdk 37`, `targetSdk 35`, `minSdk 24`)
- Two physical Android devices on the **same Wi-Fi network** or **mobile hotspot**

### Install & Run
```bash
npm install
npm start
```
In a second terminal:
```bash
npm run android
```

### Build Test APK
Debug APK:
```bash
cd android && ./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```
Release APK (20 MB, ARM64 + ARMv7, R8-minified with compressed native libs, signed with debug keystore for QA testing):
```bash
cd android && ./gradlew assembleRelease
# Output: android/app/build/outputs/apk/release/app-release.apk
```

### Record Two-Device Demo Video
With either test phone connected via USB (`adb devices`):
```bash
adb shell screenrecord /sdcard/p2p_call_demo.mp4
# Press Ctrl+C after completing the call, then pull to your computer:
adb pull /sdcard/p2p_call_demo.mp4 ./
```

---

## 6. Connection Handling & Lifecycle Management

For the full architectural breakdown, see [docs/CONNECTION_AND_LIFECYCLE.md](docs/CONNECTION_AND_LIFECYCLE.md).

1. **Zero-STUN/TURN Host ICE Candidates:** `PeerConnection.RTCConfiguration(emptyList())` gathers local interface host candidates (`192.168.x.x` / hotspot subnet) directly, keeping all signaling and media inside the LAN.
2. **ICE Candidate Buffering:** Remote ICE candidates arriving before `setRemoteDescription` completes are queued in `pendingRemoteIceCandidates` and flushed immediately after `onSetSuccess()`.
3. **Unexpected Disconnection & Reconnection:**
   - `Java-WebSocket` uses `connectionLostTimeout = 5` seconds to detect dead Wi-Fi sockets promptly.
   - When the Client drops unexpectedly during a call, `P2PVideoCallController` moves to `RECONNECTING`, schedules bounded exponential auto-reconnection attempts, and exposes a manual **Reconnect / Retry Now** action.
   - `NetworkMonitor` (`ConnectivityManager.NetworkCallback`) watches Wi-Fi/LAN transitions and triggers reconnect recovery when connectivity returns.
4. **App Background / Foreground Transitions:** `AppState` listener calls `handleAppStateChange("background" | "active")`, pausing `CameraVideoCapturer` capture cleanly when backgrounded (to avoid Android camera hardware eviction) and resuming on foreground. Also re-checks Camera/Mic permissions on return to foreground.
5. **Permission Denial & Re-grant:** `PermissionsAndroid.requestMultiple` detects `DENIED` vs `NEVER_ASK_AGAIN`, surfaces `PermissionBanner`, and provides a one-tap **Settings** button (`Settings.ACTION_APPLICATION_DETAILS_SETTINGS`). Returning from Settings automatically refreshes permission state.
6. **Audio Interruptions:** `AudioFocusAndRoutingManager` requests `AUDIOFOCUS_GAIN_TRANSIENT` with `USAGE_VOICE_COMMUNICATION` and sets `MODE_IN_COMMUNICATION`. On `AUDIOFOCUS_LOSS` / `AUDIOFOCUS_LOSS_TRANSIENT` (e.g., incoming GSM phone call), local microphone audio is temporarily muted without overwriting the user's manual mute state and restored on `AUDIOFOCUS_GAIN`.
7. **Resource Cleanup & Leak Prevention:**
   - `endCall()` stops `CameraVideoCapturer`, disposes `SurfaceTextureHelper`, `VideoSource`, `AudioSource`, `VideoTrack`, `AudioTrack`, and `PeerConnection`, and restores `AudioManager` mode/speakerphone/focus.
   - `VideoRendererView` unregisters only its own `VideoSink` instance in `onDetachedFromWindow()` / `onDropViewInstance()` and releases `SurfaceViewRenderer`.
   - `P2PVideoCallBridge.subscribe()` returns a single unsubscribe callback removing all `EmitterSubscription`s, and `P2PVideoCallModule.invalidate()` detaches its `EventSink`.

---

## 7. Known Limitations & Connectivity Notes

- **Same Subnet / AP Isolation:** Because STUN/TURN servers are intentionally omitted per assignment rules, both devices must be on the same L2 subnet without router **AP/Client Isolation** (common on public/corporate/guest Wi-Fi networks, which block peer-to-peer traffic between stations). Using a personal mobile hotspot or home Wi-Fi avoids this.
- **mDNS / NSD on Certain OEMs:** Some routers or Android OEMs throttle mDNS multicast packets even with `WifiManager.MulticastLock`. If NSD discovery does not list the Host within a few seconds, the Client can always connect directly via the Host's displayed IP address and Port.
- **Background Calls:** When the app is moved to the background, camera capture is paused per Android OS camera privacy rules (audio continues unless interrupted by a phone call). A persistent Foreground Service (`foregroundServiceType="camera|microphone"`) would be required to keep camera streaming continuously in background on Android 14+.
- **1-to-1 Room Scope:** Designed for 1 Host + 1 Client per session as specified in the assignment.

---

## 8. How to Use & Test on Two Android Devices

### Step 1: Connect Both Phones to the Same Local Network
- **Option A (Wi-Fi):** Connect Phone A and Phone B to the same Wi-Fi router (make sure AP/Client Isolation is disabled).
- **Option B (Mobile Hotspot):** Enable Mobile Hotspot on Phone A and connect Phone B to Phone A's hotspot.

### Step 2: Install the APK on Both Phones
```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```
*(Or copy `app-release.apk` to both phones and install it directly.)*

### Step 3: Start Host (Device A)
1. Open **LANMeet P2P** on Device A and tap **Host a Video Call**.
2. Grant **Local Network** (Android 17+), **Camera**, and **Microphone** permissions when prompted.
3. Tap **Start Local Server** (default port `8888`).
4. Note the generated **Room ID**, **Primary Local IP**, and **Port** displayed on screen.

### Step 4: Connect Client & Call (Device B)
1. Open **LANMeet P2P** on Device B and tap **Join as Client**.
2. Grant **Local Network** permission if prompted; Android NSD will scan automatically.
3. Tap the discovered Host card (or type the Host IP, Port `8888`, and Room ID manually and tap **Connect to Host**).
4. Once joined, tap **Start Video Call**.

### Step 5: Accept / Reject & In-Call Controls
- On **Device A (Host)**, the Incoming Call screen appears — tap **Accept** (or **Decline** to test rejection).
- During the active call on either device:
  - **Mute / Unmute** microphone
  - **Cam Off / Cam On** to disable/enable camera
  - **Flip** to switch between Front and Rear cameras
  - **Speaker / Earpiece** to switch audio output
  - **Drag** the PiP preview to any corner, or **tap** the PiP box to swap local and remote feeds
  - **Tap the top-right telemetry pill** (`ms • 720p`) to inspect live WebRTC RTT, bitrate, FPS, and host ICE IPs
  - **End** to terminate the call and release camera/microphone/WebRTC resources

### Step 6: Lifecycle & Recovery Tests
- **Disconnect / Reconnect:** Toggle Wi-Fi off on Device B mid-call -> verify `RECONNECTING` state -> turn Wi-Fi back on -> tap **Retry Now** (or wait for auto-reconnect).
- **Background / Foreground:** Minimize the app mid-call (`Home`), then reopen -> camera capture pauses cleanly and resumes on return.
- **Permissions Denial & Re-grant:** Deny Camera/Mic permission -> verify the warning banner appears -> grant again via prompt or **Settings** -> verify permission status refreshes automatically on return.

