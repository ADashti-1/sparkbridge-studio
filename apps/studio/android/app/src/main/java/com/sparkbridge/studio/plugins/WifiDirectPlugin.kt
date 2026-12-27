package com.sparkbridge.studio.plugins

import android.annotation.SuppressLint
import android.content.Context
import android.net.wifi.WpsInfo
import android.net.wifi.p2p.WifiP2pConfig
import android.net.wifi.p2p.WifiP2pDevice
import android.net.wifi.p2p.WifiP2pManager
import android.os.Looper
import android.util.Base64
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

@CapacitorPlugin(name = "WifiDirect")
class WifiDirectPlugin : Plugin() {
    companion object {
        private const val DEFAULT_BRIDGE_PORT = 8080
    }

    private val executor = Executors.newCachedThreadPool()
    private var manager: WifiP2pManager? = null
    private var channel: WifiP2pManager.Channel? = null
    private var socket: Socket? = null
    private var inputStream: InputStream? = null
    private var outputStream: OutputStream? = null
    @Volatile
    private var reading = false

    override fun load() {
        super.load()
        manager = context.getSystemService(Context.WIFI_P2P_SERVICE) as? WifiP2pManager
        channel = manager?.initialize(context, Looper.getMainLooper(), null)
    }

    override fun handleOnDestroy() {
        closeSocket()
        executor.shutdownNow()
        super.handleOnDestroy()
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    fun discoverPeers(call: PluginCall) {
        val p2pManager = manager ?: run {
            call.reject("WifiP2pManager is unavailable.")
            return
        }
        val p2pChannel = channel ?: run {
            call.reject("Wi-Fi Direct channel is unavailable.")
            return
        }

        p2pManager.discoverPeers(p2pChannel, object : WifiP2pManager.ActionListener {
            override fun onSuccess() {
                p2pManager.requestPeers(p2pChannel) { peerList ->
                    val peersArray = JSArray()
                    for (device: WifiP2pDevice in peerList.deviceList) {
                        val obj = JSObject()
                        obj.put("deviceAddress", device.deviceAddress)
                        obj.put("deviceName", device.deviceName ?: device.deviceAddress)
                        obj.put("status", device.status)
                        peersArray.put(obj)
                    }
                    val ret = JSObject()
                    ret.put("peers", peersArray)
                    call.resolve(ret)
                }
            }

            override fun onFailure(reasonCode: Int) {
                call.reject("Wi-Fi Direct peer discovery failed (code=$reasonCode).")
            }
        })
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    fun connect(call: PluginCall) {
        val p2pManager = manager ?: run {
            call.reject("WifiP2pManager is unavailable.")
            return
        }
        val p2pChannel = channel ?: run {
            call.reject("Wi-Fi Direct channel is unavailable.")
            return
        }
        val deviceAddress = call.getString("deviceAddress") ?: run {
            call.reject("Missing 'deviceAddress' argument.")
            return
        }
        val port = call.getInt("port", DEFAULT_BRIDGE_PORT) ?: DEFAULT_BRIDGE_PORT

        val config = WifiP2pConfig().apply {
            this.deviceAddress = deviceAddress
            wps.setup = WpsInfo.PBC
        }

        p2pManager.connect(p2pChannel, config, object : WifiP2pManager.ActionListener {
            override fun onSuccess() {
                p2pManager.requestConnectionInfo(p2pChannel) { info ->
                    val hostAddress = info.groupOwnerAddress?.hostAddress
                    if (hostAddress != null) {
                        openBridgeSocket(hostAddress, port, call)
                    } else {
                        val ret = JSObject()
                        ret.put("hostAddress", "")
                        ret.put("port", port)
                        emitStatus("connected", null)
                        call.resolve(ret)
                    }
                }
            }

            override fun onFailure(reasonCode: Int) {
                emitStatus("error", "Wi-Fi Direct connect failed (code=$reasonCode).")
                call.reject("Wi-Fi Direct connect failed (code=$reasonCode).")
            }
        })
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        closeSocket()
        val p2pManager = manager
        val p2pChannel = channel
        if (p2pManager != null && p2pChannel != null) {
            p2pManager.removeGroup(p2pChannel, null)
        }
        emitStatus("disconnected", null)
        call.resolve()
    }

    @PluginMethod
    fun send(call: PluginCall) {
        val out = outputStream ?: run {
            call.reject("Wi-Fi Direct TCP bridge is not connected.")
            return
        }
        val data = call.getString("data") ?: run {
            call.reject("Missing 'data' argument.")
            return
        }
        val encoding = call.getString("encoding", "utf8") ?: "utf8"
        val bytes = if (encoding == "base64") {
            Base64.decode(data, Base64.DEFAULT)
        } else {
            data.toByteArray(StandardCharsets.UTF_8)
        }
        executor.execute {
            try {
                out.write(bytes)
                out.flush()
                call.resolve()
            } catch (e: IOException) {
                call.reject("Failed to send over Wi-Fi Direct bridge: ${e.message}", e)
            }
        }
    }

    private fun openBridgeSocket(hostAddress: String, port: Int, call: PluginCall) {
        executor.execute {
            try {
                closeSocket()
                val tcpSocket = Socket()
                tcpSocket.connect(InetSocketAddress(hostAddress, port), 5000)
                socket = tcpSocket
                inputStream = tcpSocket.getInputStream()
                outputStream = tcpSocket.getOutputStream()
                reading = true

                val ret = JSObject()
                ret.put("hostAddress", hostAddress)
                ret.put("port", port)
                emitStatus("connected", null)
                call.resolve(ret)

                startReadLoop()
            } catch (e: IOException) {
                closeSocket()
                emitStatus("error", e.message)
                call.reject("Failed to open Wi-Fi Direct TCP bridge: ${e.message}", e)
            }
        }
    }

    private fun startReadLoop() {
        val buffer = ByteArray(2048)
        while (reading) {
            try {
                val stream = inputStream ?: break
                val count = stream.read(buffer)
                if (count > 0) {
                    val chunk = buffer.copyOf(count)
                    val payload = JSObject()
                    payload.put("data", String(chunk, StandardCharsets.UTF_8))
                    payload.put("base64", Base64.encodeToString(chunk, Base64.NO_WRAP))
                    notifyListeners("data", payload)
                }
            } catch (e: IOException) {
                if (reading) {
                    closeSocket()
                    emitStatus("disconnected", e.message)
                }
                break
            }
        }
    }

    private fun closeSocket() {
        reading = false
        try {
            inputStream?.close()
        } catch (_: IOException) {
        }
        try {
            outputStream?.close()
        } catch (_: IOException) {
        }
        try {
            socket?.close()
        } catch (_: IOException) {
        }
        inputStream = null
        outputStream = null
        socket = null
    }

    private fun emitStatus(state: String, error: String?) {
        val payload = JSObject()
        payload.put("state", state)
        if (error != null) {
            payload.put("error", error)
        }
        notifyListeners("status", payload)
    }
}
