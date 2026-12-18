package com.videocallapp.p2p

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.PermissionInfo
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule

class P2PVideoCallModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  private val controller: P2PVideoCallController
    get() = P2PVideoCallController.getInstance(reactContext)
  private var listenerCount = 0

  private val eventSink = object : P2PVideoCallController.EventSink {
    override fun emit(eventName: String, params: Map<String, Any?>) {
      if (!reactContext.hasActiveReactInstance()) return
      try {
        val map = toWritableMap(params)
        reactContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit(eventName, map)
      } catch (_: Exception) {
      }
    }
  }

  init {
    controller.addListener(eventSink)
  }

  override fun getName(): String = NAME

  override fun invalidate() {
    controller.removeListener(eventSink)
    super.invalidate()
  }

  @ReactMethod
  fun addListener(eventName: String) {
    listenerCount += 1
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    listenerCount = (listenerCount - count).coerceAtLeast(0)
  }

  @ReactMethod
  fun startLocalServer(port: Int, promise: Promise) {
    val targetPort = if (port > 0) port else LocalSignalingServer.DEFAULT_PORT
    controller.startLocalServer(targetPort) { result ->
      result.onSuccess { info ->
        promise.resolve(toWritableMap(info))
      }.onFailure { err ->
        promise.reject("SERVER_START_ERROR", err.message, err)
      }
    }
  }

  @ReactMethod
  fun stopLocalServer(promise: Promise) {
    controller.stopLocalServer {
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun startDiscovery(promise: Promise) {
    try {
      controller.startDiscovery()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("DISCOVERY_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun stopDiscovery(promise: Promise) {
    try {
      controller.stopDiscovery()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("DISCOVERY_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun connectToHost(ip: String, port: Int, roomId: String?, promise: Promise) {
    val targetPort = if (port > 0) port else LocalSignalingServer.DEFAULT_PORT
    controller.connectToHost(ip, targetPort, roomId ?: "") {
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun disconnectFromHost(promise: Promise) {
    controller.disconnectFromHost {
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun reconnectToHost(promise: Promise) {
    controller.reconnectToHost { started ->
      promise.resolve(started)
    }
  }

  @ReactMethod
  fun startLocalPreview(promise: Promise) {
    controller.startLocalPreview { result ->
      result.onSuccess {
        promise.resolve(true)
      }.onFailure { err ->
        promise.reject("PREVIEW_ERROR", err.message, err)
      }
    }
  }

  @ReactMethod
  fun stopLocalPreview(promise: Promise) {
    controller.stopLocalPreview()
    promise.resolve(true)
  }

  @ReactMethod
  fun startVideoCall(promise: Promise) {
    controller.startVideoCall { result ->
      result.onSuccess {
        promise.resolve(true)
      }.onFailure { err ->
        promise.reject("CALL_START_ERROR", err.message, err)
      }
    }
  }

  @ReactMethod
  fun acceptCall(promise: Promise) {
    controller.acceptCall { result ->
      result.onSuccess {
        promise.resolve(true)
      }.onFailure { err ->
        promise.reject("CALL_ACCEPT_ERROR", err.message, err)
      }
    }
  }

  @ReactMethod
  fun rejectCall(promise: Promise) {
    controller.rejectCall()
    promise.resolve(true)
  }

  @ReactMethod
  fun endCall(promise: Promise) {
    controller.endCall()
    promise.resolve(true)
  }

  @ReactMethod
  fun switchCamera(promise: Promise) {
    controller.switchCamera { isFront ->
      promise.resolve(isFront)
    }
  }

  @ReactMethod
  fun toggleMicrophone(promise: Promise) {
    promise.resolve(controller.toggleMicrophone())
  }

  @ReactMethod
  fun toggleCamera(promise: Promise) {
    promise.resolve(controller.toggleCamera())
  }

  @ReactMethod
  fun toggleSpeaker(promise: Promise) {
    promise.resolve(controller.toggleSpeaker())
  }

  @ReactMethod
  fun getCallStats(promise: Promise) {
    controller.getCallStats { stats ->
      promise.resolve(toWritableMap(stats))
    }
  }

  @ReactMethod
  fun copyToClipboard(text: String, promise: Promise) {
    try {
      val cm = reactContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
      cm?.setPrimaryClip(ClipData.newPlainText("LANMeet", text))
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("CLIPBOARD_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun handleAppStateChange(state: String, promise: Promise) {
    controller.handleAppStateChange(state)
    promise.resolve(true)
  }

  @ReactMethod
  fun setKeepScreenOn(enabled: Boolean, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }
    activity.runOnUiThread {
      if (enabled) {
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      } else {
        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun getLocalNetworkInfo(promise: Promise) {
    val snapshot = controller.getNetworkSnapshot()
    val enriched = snapshot.toMutableMap()
    enriched["deviceName"] = Build.MODEL ?: "Android Device"
    promise.resolve(toWritableMap(enriched))
  }

  @ReactMethod
  fun markPermissionsRequested(promise: Promise) {
    reactContext
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_PERMISSIONS_REQUESTED, true)
      .apply()
    promise.resolve(true)
  }

  @ReactMethod
  fun checkPermissions(promise: Promise) {
    val cameraGranted = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.CAMERA,
    ) == PackageManager.PERMISSION_GRANTED
    val micGranted = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.RECORD_AUDIO,
    ) == PackageManager.PERMISSION_GRANTED

    val needsLocalNetwork = isLocalNetworkRuntimePermissionRequired()
    val localNetworkGranted = if (needsLocalNetwork) {
      ContextCompat.checkSelfPermission(
        reactContext,
        LOCAL_NETWORK_PERMISSION,
      ) == PackageManager.PERMISSION_GRANTED
    } else {
      true
    }

    val allGranted = cameraGranted && micGranted && localNetworkGranted
    val hasPrompted = reactContext
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getBoolean(KEY_PERMISSIONS_REQUESTED, false)
    val activity = reactContext.currentActivity
    var neverAskAgain = false
    if (!allGranted && hasPrompted && activity != null) {
      if (!cameraGranted && !ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.CAMERA)) {
        neverAskAgain = true
      }
      if (!micGranted && !ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.RECORD_AUDIO)) {
        neverAskAgain = true
      }
      if (needsLocalNetwork && !localNetworkGranted && !ActivityCompat.shouldShowRequestPermissionRationale(activity, LOCAL_NETWORK_PERMISSION)) {
        neverAskAgain = true
      }
    }

    promise.resolve(
      Arguments.createMap().apply {
        putBoolean("camera", cameraGranted)
        putBoolean("microphone", micGranted)
        putBoolean("localNetwork", localNetworkGranted)
        putBoolean("needsLocalNetworkPermission", needsLocalNetwork)
        putBoolean("allGranted", allGranted)
        putBoolean("neverAskAgain", neverAskAgain)
      }
    )
  }

  private fun isLocalNetworkRuntimePermissionRequired(): Boolean {
    if (Build.VERSION.SDK_INT < 36) return false
    return try {
      val info = reactContext.packageManager.getPermissionInfo(LOCAL_NETWORK_PERMISSION, 0)
      @Suppress("DEPRECATION")
      val baseProtection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        info.protection
      } else {
        info.protectionLevel and PermissionInfo.PROTECTION_MASK_BASE
      }
      baseProtection == PermissionInfo.PROTECTION_DANGEROUS
    } catch (_: Exception) {
      false
    }
  }

  @ReactMethod
  fun openAppSettings(promise: Promise) {
    try {
      val intent = Intent(
        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
        Uri.fromParts("package", reactContext.packageName, null),
      ).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SETTINGS_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun cleanup(promise: Promise) {
    controller.cleanupAll()
    promise.resolve(true)
  }

  private fun toWritableMap(map: Map<String, Any?>): WritableMap {
    val writable = Arguments.createMap()
    for ((key, value) in map) {
      when (value) {
        null -> writable.putNull(key)
        is Boolean -> writable.putBoolean(key, value)
        is Int -> writable.putInt(key, value)
        is Long -> writable.putDouble(key, value.toDouble())
        is Double -> writable.putDouble(key, value)
        is Float -> writable.putDouble(key, value.toDouble())
        is String -> writable.putString(key, value)
        is List<*> -> writable.putArray(key, toWritableArray(value))
        else -> writable.putString(key, value.toString())
      }
    }
    return writable
  }

  private fun toWritableArray(list: List<*>): WritableArray {
    val array = Arguments.createArray()
    for (item in list) {
      when (item) {
        null -> array.pushNull()
        is Boolean -> array.pushBoolean(item)
        is Int -> array.pushInt(item)
        is Double -> array.pushDouble(item)
        is String -> array.pushString(item)
        else -> array.pushString(item.toString())
      }
    }
    return array
  }

  companion object {
    const val NAME = "P2PVideoCall"
    private const val LOCAL_NETWORK_PERMISSION = "android.permission.ACCESS_LOCAL_NETWORK"
    private const val PREFS_NAME = "p2p_permissions"
    private const val KEY_PERMISSIONS_REQUESTED = "permissions_requested_once"
  }
}
