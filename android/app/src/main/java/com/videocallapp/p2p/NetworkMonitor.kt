package com.videocallapp.p2p

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import java.util.concurrent.atomic.AtomicBoolean

class NetworkMonitor(
  context: Context,
  private val listener: Listener,
) {
  interface Listener {
    fun onNetworkChanged(isLocalNetworkAvailable: Boolean, transportType: String, localIp: String)
  }

  private val connectivityManager =
    context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
  private val registered = AtomicBoolean(false)

  private val networkCallback = object : ConnectivityManager.NetworkCallback() {
    override fun onAvailable(network: Network) {
      emitCurrentState()
    }

    override fun onLost(network: Network) {
      emitCurrentState()
    }

    override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) {
      emitCurrentState()
    }
  }

  fun start() {
    if (!registered.compareAndSet(false, true)) return
    val cm = connectivityManager ?: return
    try {
      val request = NetworkRequest.Builder()
        .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
        .addTransportType(NetworkCapabilities.TRANSPORT_ETHERNET)
        .build()
      cm.registerNetworkCallback(request, networkCallback)
    } catch (_: Exception) {
      registered.set(false)
    }
    emitCurrentState()
  }

  fun stop() {
    if (!registered.compareAndSet(true, false)) return
    try {
      connectivityManager?.unregisterNetworkCallback(networkCallback)
    } catch (_: Exception) {
    }
  }

  fun getCurrentStatus(): Triple<Boolean, String, String> {
    val ips = NsdDiscoveryManager.getLocalIpv4Addresses()
    val primaryIp = ips.firstOrNull().orEmpty()
    val isWifiUp = isWifiTransportActive()
    val hasLocalLan = primaryIp.isNotEmpty() || isWifiUp
    val transport = when {
      isWifiUp -> "Wi-Fi"
      primaryIp.isNotEmpty() -> "Hotspot / LAN"
      else -> "Offline"
    }
    return Triple(hasLocalLan, transport, primaryIp)
  }

  private fun isWifiTransportActive(): Boolean {
    val cm = connectivityManager ?: return false
    return try {
      @Suppress("DEPRECATION")
      cm.allNetworks.any { network ->
        val caps = cm.getNetworkCapabilities(network)
        caps != null && (
          caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
          )
      }
    } catch (_: Exception) {
      false
    }
  }

  private fun emitCurrentState() {
    val (available, transport, ip) = getCurrentStatus()
    listener.onNetworkChanged(available, transport, ip)
  }
}
