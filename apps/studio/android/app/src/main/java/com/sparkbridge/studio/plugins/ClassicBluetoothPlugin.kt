package com.sparkbridge.studio.plugins

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.nio.charset.StandardCharsets
import java.util.UUID
import java.util.concurrent.Executors

@CapacitorPlugin(
    name = "ClassicBluetooth",
    permissions = [
        Permission(strings = [Manifest.permission.BLUETOOTH_CONNECT], alias = "connect"),
        Permission(strings = [Manifest.permission.BLUETOOTH_SCAN], alias = "scan"),
    ]
)
class ClassicBluetoothPlugin : Plugin() {
    companion object {
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    }

    private val executor = Executors.newCachedThreadPool()
    private var bluetoothAdapter: BluetoothAdapter? = null
    private var socket: BluetoothSocket? = null
    private var inputStream: InputStream? = null
    private var outputStream: OutputStream? = null
    @Volatile
    private var reading = false

    override fun load() {
        super.load()
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        bluetoothAdapter = manager?.adapter
    }

    override fun handleOnDestroy() {
        closeConnection()
        executor.shutdownNow()
        super.handleOnDestroy()
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    fun listPaired(call: PluginCall) {
        if (!hasConnectPermission()) {
            requestPermissionForAlias("connect", call, "onPermissionResult")
            return
        }
        val adapter = bluetoothAdapter ?: run {
            call.reject("Bluetooth adapter is unavailable.")
            return
        }
        val devicesArray = JSArray()
        for (device: BluetoothDevice in adapter.bondedDevices) {
            val obj = JSObject()
            obj.put("address", device.address)
            obj.put("name", device.name ?: device.address)
            devicesArray.put(obj)
        }
        val ret = JSObject()
        ret.put("devices", devicesArray)
        call.resolve(ret)
    }

    @PermissionCallback
    private fun onPermissionResult(call: PluginCall) {
        if (hasConnectPermission()) {
            when (call.methodName) {
                "listPaired" -> listPaired(call)
                "connect" -> connect(call)
                else -> call.resolve()
            }
        } else {
            call.reject("Bluetooth connect permission is required on Android 12+.")
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    fun connect(call: PluginCall) {
        if (!hasConnectPermission()) {
            requestPermissionForAlias("connect", call, "onPermissionResult")
            return
        }
        val address = call.getString("address") ?: run {
            call.reject("Bluetooth MAC 'address' is required.")
            return
        }
        val adapter = bluetoothAdapter ?: run {
            call.reject("Bluetooth adapter is unavailable.")
            return
        }

        executor.execute {
            try {
                closeConnection()
                val device = adapter.getRemoteDevice(address)
                val rfcommSocket = device.createRfcommSocketToServiceRecord(SPP_UUID)
                adapter.cancelDiscovery()
                rfcommSocket.connect()

                socket = rfcommSocket
                inputStream = rfcommSocket.inputStream
                outputStream = rfcommSocket.outputStream
                reading = true
                emitStatus("connected", null)
                call.resolve()

                startReadLoop()
            } catch (e: IOException) {
                closeConnection()
                emitStatus("error", e.message)
                call.reject("Failed to connect to Bluetooth SPP device: ${e.message}", e)
            }
        }
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        closeConnection()
        emitStatus("disconnected", null)
        call.resolve()
    }

    @PluginMethod
    fun write(call: PluginCall) {
        val out = outputStream ?: run {
            call.reject("Classic Bluetooth SPP is not connected.")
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
        try {
            out.write(bytes)
            out.flush()
            call.resolve()
        } catch (e: IOException) {
            call.reject("Failed to write over Bluetooth SPP: ${e.message}", e)
        }
    }

    private fun startReadLoop() {
        val buffer = ByteArray(1024)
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
                    closeConnection()
                    emitStatus("disconnected", e.message)
                }
                break
            }
        }
    }

    private fun closeConnection() {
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

    private fun hasConnectPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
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
