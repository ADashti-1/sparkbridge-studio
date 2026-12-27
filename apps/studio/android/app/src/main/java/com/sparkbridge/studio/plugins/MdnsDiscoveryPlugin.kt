package com.sparkbridge.studio.plugins

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap

@CapacitorPlugin(name = "MdnsDiscovery")
class MdnsDiscoveryPlugin : Plugin() {
    private var nsdManager: NsdManager? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun load() {
        super.load()
        nsdManager = context.getSystemService(Context.NSD_SERVICE) as? NsdManager
    }

    @PluginMethod
    fun discover(call: PluginCall) {
        val manager = nsdManager ?: run {
            call.reject("NsdManager is unavailable.")
            return
        }

        val serviceTypesArray = call.getArray("serviceTypes")
        val serviceTypes = mutableListOf<String>()
        if (serviceTypesArray != null) {
            for (i in 0 until serviceTypesArray.length()) {
                val type = serviceTypesArray.optString(i)
                if (!type.isNullOrBlank()) {
                    serviceTypes.add(type)
                }
            }
        }
        if (serviceTypes.isEmpty()) {
            serviceTypes.add("_sparkbridge._tcp.")
            serviceTypes.add("_arduino._tcp.")
        }

        val timeoutMs = call.getInt("timeoutMs", 3000)?.toLong() ?: 3000L
        val discovered = ConcurrentHashMap<String, JSObject>()
        val listeners = mutableListOf<NsdManager.DiscoveryListener>()

        for (serviceType in serviceTypes) {
            val listener = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(regType: String) {}
                override fun onServiceFound(service: NsdServiceInfo) {
                    manager.resolveService(service, object : NsdManager.ResolveListener {
                        override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {}
                        override fun onServiceResolved(resolved: NsdServiceInfo) {
                            val host = resolved.host?.hostAddress ?: return
                            val port = resolved.port
                            val key = "$host:$port"
                            val record = JSObject()
                            record.put("name", resolved.serviceName ?: host)
                            record.put("host", host)
                            record.put("port", port)
                            record.put("serviceType", resolved.serviceType ?: serviceType)

                            val txt = JSObject()
                            for ((k, v) in resolved.attributes) {
                                if (v != null) {
                                    txt.put(k, String(v, StandardCharsets.UTF_8))
                                }
                            }
                            record.put("txt", txt)
                            discovered[key] = record
                        }
                    })
                }
                override fun onServiceLost(service: NsdServiceInfo) {}
                override fun onDiscoveryStopped(serviceType: String) {}
                override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                    try {
                        manager.stopServiceDiscovery(this)
                    } catch (_: IllegalArgumentException) {
                    }
                }
                override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
            }

            listeners.add(listener)
            try {
                manager.discoverServices(serviceType, NsdManager.PROTOCOL_DNS_SD, listener)
            } catch (_: Exception) {
                // Ignore duplicate or invalid service type discovery errors
            }
        }

        mainHandler.postDelayed({
            for (listener in listeners) {
                try {
                    manager.stopServiceDiscovery(listener)
                } catch (_: IllegalArgumentException) {
                }
            }
            val servicesArray = JSArray()
            for (record in discovered.values) {
                servicesArray.put(record)
            }
            val ret = JSObject()
            ret.put("services", servicesArray)
            call.resolve(ret)
        }, timeoutMs)
    }
}
