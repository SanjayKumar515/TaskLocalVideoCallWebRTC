package com.videocallapp.p2p

import android.content.Context
import android.widget.FrameLayout
import org.webrtc.RendererCommon
import org.webrtc.SurfaceViewRenderer

class VideoRendererView(context: Context) : FrameLayout(context) {
  private val surfaceView = SurfaceViewRenderer(context)
  private val controller = P2PVideoCallController.getInstance(context)
  private val webRTC = controller.getWebRTCManager()

  private var initialized = false
  private var streamType: String = "local"
  private var mirror: Boolean = false
  private var zOrderMediaOverlay: Boolean = false
  private var scalingType: RendererCommon.ScalingType = RendererCommon.ScalingType.SCALE_ASPECT_FILL

  private val measureAndLayout = Runnable {
    measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
    )
    layout(left, top, right, bottom)
  }

  init {
    addView(
      surfaceView,
      LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT),
    )
    surfaceView.setEnableHardwareScaler(true)
  }

  override fun requestLayout() {
    super.requestLayout()
    post(measureAndLayout)
  }

  fun setStreamType(type: String) {
    if (streamType == type) return
    if (initialized) {
      unregisterCurrentSink()
    }
    streamType = type
    if (initialized) {
      registerCurrentSink()
    }
  }

  fun setMirror(shouldMirror: Boolean) {
    mirror = shouldMirror
    surfaceView.setMirror(mirror)
  }

  fun setZOrderOverlay(overlay: Boolean) {
    zOrderMediaOverlay = overlay
    surfaceView.setZOrderMediaOverlay(overlay)
  }

  fun setObjectFit(fit: String) {
    scalingType = if (fit == "contain") {
      RendererCommon.ScalingType.SCALE_ASPECT_FIT
    } else {
      RendererCommon.ScalingType.SCALE_ASPECT_FILL
    }
    surfaceView.setScalingType(scalingType)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    ensureInitialized()
    registerCurrentSink()
  }

  override fun onDetachedFromWindow() {
    cleanup()
    super.onDetachedFromWindow()
  }

  fun cleanup() {
    if (!initialized) return
    unregisterCurrentSink()
    try {
      surfaceView.clearImage()
      surfaceView.release()
    } catch (_: Exception) {
    }
    initialized = false
  }

  private fun ensureInitialized() {
    if (initialized) return
    try {
      surfaceView.init(webRTC.eglBase.eglBaseContext, null)
      surfaceView.setScalingType(scalingType)
      surfaceView.setMirror(mirror)
      surfaceView.setZOrderMediaOverlay(zOrderMediaOverlay)
      initialized = true
    } catch (_: Exception) {
    }
  }

  private fun registerCurrentSink() {
    if (streamType == "remote") {
      webRTC.registerRemoteSink(surfaceView)
    } else {
      webRTC.registerLocalSink(surfaceView)
    }
  }

  private fun unregisterCurrentSink() {
    if (streamType == "remote") {
      webRTC.unregisterRemoteSink(surfaceView)
    } else {
      webRTC.unregisterLocalSink(surfaceView)
    }
  }
}
