package com.videocallapp.p2p

import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class VideoRendererViewManager : SimpleViewManager<VideoRendererView>() {
  override fun getName(): String = REACT_CLASS

  override fun createViewInstance(reactContext: ThemedReactContext): VideoRendererView {
    return VideoRendererView(reactContext)
  }

  override fun onDropViewInstance(view: VideoRendererView) {
    view.cleanup()
    super.onDropViewInstance(view)
  }

  @ReactProp(name = "streamType")
  fun setStreamType(view: VideoRendererView, streamType: String?) {
    view.setStreamType(streamType ?: "local")
  }

  @ReactProp(name = "mirror")
  fun setMirror(view: VideoRendererView, mirror: Boolean) {
    view.setMirror(mirror)
  }

  @ReactProp(name = "zOrderMediaOverlay")
  fun setZOrderMediaOverlay(view: VideoRendererView, overlay: Boolean) {
    view.setZOrderOverlay(overlay)
  }

  @ReactProp(name = "objectFit")
  fun setObjectFit(view: VideoRendererView, objectFit: String?) {
    view.setObjectFit(objectFit ?: "cover")
  }

  companion object {
    const val REACT_CLASS = "P2PVideoRendererView"
  }
}
