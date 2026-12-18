# WebRTC native classes (must not be obfuscated or stripped in release builds)
-keep class org.webrtc.** { *; }
-dontwarn org.webrtc.**

# Java-WebSocket
-keep class org.java_websocket.** { *; }
-dontwarn org.java_websocket.**

# Native P2P Video Call React Native bridge
-keep class com.videocallapp.** { *; }
