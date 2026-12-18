package com.videocallapp.p2p

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import java.net.Inet4Address
import java.net.NetworkInterface
import java.nio.charset.StandardCharsets
import java.util.ArrayDeque

data class DiscoveredHost(
  val serviceName: String,
  val hostName: String,
  val ip: String,
  val port: Int,
  val roomId: String,
)

class NsdDiscoveryManager(
  private val context: Context,
  private val listener: Listener,
) {
  interface Listener {
    fun onServiceRegistered(serviceName: String)
    fun onHostDiscovered(host: DiscoveredHost)
    fun onHostLost(serviceName: String)
    fun onDiscoveryStateChanged(isDiscovering: Boolean)
    fun onNsdError(message: String)
  }

  private val nsdManager: NsdManager? =
    context.getSystemService(Context.NSD_SERVICE) as? NsdManager
  private val wifiManager: WifiManager? =
    context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager

  private var multicastLock: WifiManager.MulticastLock? = null
  private var registrationListener: NsdManager.RegistrationListener? = null
  private var discoveryListener: NsdManager.DiscoveryListener? = null
  private var registeredServiceName: String? = null

  private val resolveQueue = ArrayDeque<NsdServiceInfo>()
  private var isResolving = false
  private val discoveredServices = mutableMapOf<String, DiscoveredHost>()
  private val lock = Any()

  fun registerService(port: Int, roomId: String) {
    unregisterService()
    val manager = nsdManager ?: run {
      listener.onNsdError("Android NSD service unavailable on this device")
      return
    }

    acquireMulticastLock()

    val modelSlug = (Build.MODEL ?: "Android").replace(Regex("[^A-Za-z0-9]"), "").take(10)
    val desiredName = "P2PVideo_${roomId}_$modelSlug"
    val primaryIp = getLocalIpv4Addresses().firstOrNull().orEmpty()
    val serviceInfo = NsdServiceInfo().apply {
      serviceName = desiredName
      serviceType = SERVICE_TYPE
      setPort(port)
      setAttribute("roomId", roomId)
      setAttribute("device", Build.MODEL ?: "Android Host")
      if (primaryIp.isNotEmpty()) {
        setAttribute("ip", primaryIp)
      }
    }

    val regListener = object : NsdManager.RegistrationListener {
      override fun onServiceRegistered(info: NsdServiceInfo) {
        registeredServiceName = info.serviceName
        listener.onServiceRegistered(info.serviceName)
      }

      override fun onRegistrationFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
        listener.onNsdError("NSD registration failed (code $errorCode)")
      }

      override fun onServiceUnregistered(serviceInfo: NsdServiceInfo) {
        registeredServiceName = null
      }

      override fun onUnregistrationFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
        registeredServiceName = null
      }
    }

    registrationListener = regListener
    try {
      manager.registerService(serviceInfo, NsdManager.PROTOCOL_DNS_SD, regListener)
    } catch (se: SecurityException) {
      listener.onNsdError("Missing Local Network permission: ${se.message}. You can still connect via Manual IP.")
    } catch (e: Exception) {
      listener.onNsdError("Failed to register NSD service: ${e.message}")
    }
  }

  fun unregisterService() {
    val reg = registrationListener
    registrationListener = null
    registeredServiceName = null
    if (reg != null) {
      try {
        nsdManager?.unregisterService(reg)
      } catch (_: Exception) {
      }
    }
    releaseMulticastLockIfIdle()
  }

  fun startDiscovery() {
    stopDiscovery()
    val manager = nsdManager ?: run {
      listener.onNsdError("Android NSD service unavailable on this device")
      return
    }

    acquireMulticastLock()

    synchronized(lock) {
      discoveredServices.clear()
      resolveQueue.clear()
      isResolving = false
    }

    val discListener = object : NsdManager.DiscoveryListener {
      override fun onDiscoveryStarted(regType: String) {
        listener.onDiscoveryStateChanged(true)
      }

      override fun onServiceFound(service: NsdServiceInfo) {
        if (!service.serviceType.contains("_p2pvideo")) return
        if (service.serviceName == registeredServiceName) return
        enqueueResolve(service)
      }

      override fun onServiceLost(service: NsdServiceInfo) {
        synchronized(lock) {
          discoveredServices.remove(service.serviceName)
        }
        listener.onHostLost(service.serviceName)
      }

      override fun onDiscoveryStopped(serviceType: String) {
        listener.onDiscoveryStateChanged(false)
      }

      override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
        listener.onDiscoveryStateChanged(false)
        listener.onNsdError("NSD discovery failed to start (code $errorCode)")
        stopDiscovery()
      }

      override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {
        listener.onDiscoveryStateChanged(false)
      }
    }

    discoveryListener = discListener
    try {
      manager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discListener)
    } catch (se: SecurityException) {
      listener.onDiscoveryStateChanged(false)
      listener.onNsdError("Missing Local Network permission: ${se.message}")
    } catch (e: Exception) {
      listener.onDiscoveryStateChanged(false)
      listener.onNsdError("Failed to start NSD discovery: ${e.message}")
    }
  }

  fun stopDiscovery() {
    val disc = discoveryListener
    discoveryListener = null
    synchronized(lock) {
      resolveQueue.clear()
      isResolving = false
    }
    if (disc != null) {
      try {
        nsdManager?.stopServiceDiscovery(disc)
      } catch (_: Exception) {
      }
    }
    listener.onDiscoveryStateChanged(false)
    releaseMulticastLockIfIdle()
  }

  private fun enqueueResolve(service: NsdServiceInfo) {
    synchronized(lock) {
      resolveQueue.addLast(service)
      if (!isResolving) {
        isResolving = true
        resolveNextLocked()
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun resolveNextLocked() {
    val next = resolveQueue.pollFirst()
    if (next == null) {
      isResolving = false
      return
    }
    val manager = nsdManager ?: run {
      isResolving = false
      return
    }

    try {
      manager.resolveService(next, object : NsdManager.ResolveListener {
        override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
          synchronized(lock) {
            resolveNextLocked()
          }
        }

        override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
          val ipv4FromHostList = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            serviceInfo.hostAddresses.firstOrNull { it is Inet4Address && !it.isLoopbackAddress }?.hostAddress
          } else {
            null
          }
          val ipv4FromHost = (serviceInfo.host as? Inet4Address)
            ?.takeIf { !it.isLoopbackAddress }
            ?.hostAddress
          val ipAttr = serviceInfo.attributes["ip"]?.let {
            String(it, StandardCharsets.UTF_8)
          }?.trim()
          val rawFallbackIp = serviceInfo.host?.hostAddress?.substringBefore("%")
          val hostAddress = ipv4FromHostList
            ?: ipv4FromHost
            ?: ipAttr?.takeIf { it.isNotEmpty() }
            ?: rawFallbackIp?.takeIf { !it.startsWith("fe80", ignoreCase = true) }

          if (!hostAddress.isNullOrBlank()) {
            val roomAttr = serviceInfo.attributes["roomId"]?.let {
              String(it, StandardCharsets.UTF_8)
            }
            val deviceAttr = serviceInfo.attributes["device"]?.let {
              String(it, StandardCharsets.UTF_8)
            }
            val fallbackRoom = parseRoomIdFromName(serviceInfo.serviceName)
            val resolvedRoom = roomAttr?.ifBlank { fallbackRoom } ?: fallbackRoom
            val host = DiscoveredHost(
              serviceName = serviceInfo.serviceName,
              hostName = deviceAttr?.ifBlank { serviceInfo.serviceName } ?: serviceInfo.serviceName,
              ip = hostAddress,
              port = serviceInfo.port,
              roomId = resolvedRoom,
            )
            synchronized(lock) {
              discoveredServices[host.serviceName] = host
            }
            listener.onHostDiscovered(host)
          }
          synchronized(lock) {
            resolveNextLocked()
          }
        }
      })
    } catch (_: Exception) {
      synchronized(lock) {
        resolveNextLocked()
      }
    }
  }

  private fun parseRoomIdFromName(serviceName: String): String {
    val parts = serviceName.split("_")
    return if (parts.size >= 2) parts[1] else ""
  }

  private fun acquireMulticastLock() {
    try {
      if (multicastLock == null) {
        multicastLock = wifiManager?.createMulticastLock("p2p_video_nsd_lock")?.apply {
          setReferenceCounted(false)
        }
      }
      if (multicastLock?.isHeld == false) {
        multicastLock?.acquire()
      }
    } catch (_: Exception) {
    }
  }

  private fun releaseMulticastLockIfIdle() {
    if (registrationListener == null && discoveryListener == null) {
      try {
        if (multicastLock?.isHeld == true) {
          multicastLock?.release()
        }
      } catch (_: Exception) {
      }
    }
  }

  fun release() {
    stopDiscovery()
    unregisterService()
  }

  companion object {
    const val SERVICE_TYPE = "_p2pvideo._tcp."

    fun getLocalIpv4Addresses(): List<String> {
      val preferred = mutableListOf<String>()
      val fallback = mutableListOf<String>()
      try {
        val interfaces = NetworkInterface.getNetworkInterfaces() ?: return emptyList()
        while (interfaces.hasMoreElements()) {
          val nif = interfaces.nextElement()
          if (!nif.isUp || nif.isLoopback || nif.isVirtual) continue
          val name = nif.name.lowercase()
          // Skip cellular, clat/v4-rmnet, VPN tunnel, and Wi-Fi Direct interfaces when picking LAN IP
          if (
            name.contains("rmnet") ||
            name.contains("clat") ||
            name.contains("ccmni") ||
            name.contains("tun") ||
            name.contains("ppp") ||
            name.contains("ipsec") ||
            name.contains("p2p") ||
            name.startsWith("dummy")
          ) {
            continue
          }
          val addrs = nif.inetAddresses
          while (addrs.hasMoreElements()) {
            val addr = addrs.nextElement()
            if (addr is Inet4Address && !addr.isLoopbackAddress) {
              val ip = addr.hostAddress ?: continue
              if (
                name.startsWith("wlan") ||
                name.startsWith("ap") ||
                name.startsWith("swlan") ||
                name.startsWith("softap") ||
                name.startsWith("eth")
              ) {
                preferred.add(ip)
              } else {
                fallback.add(ip)
              }
            }
          }
        }
      } catch (_: Exception) {
      }
      return (preferred + fallback).distinct()
    }
  }
}
