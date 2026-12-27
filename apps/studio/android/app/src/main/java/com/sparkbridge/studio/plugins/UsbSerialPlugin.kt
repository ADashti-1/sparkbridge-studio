package com.sparkbridge.studio.plugins

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import android.util.Base64
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.hoho.android.usbserial.driver.UsbSerialDriver
import com.hoho.android.usbserial.driver.UsbSerialPort
import com.hoho.android.usbserial.driver.UsbSerialProber
import com.hoho.android.usbserial.util.SerialInputOutputManager
import java.io.IOException
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

@CapacitorPlugin(name = "UsbSerial")
class UsbSerialPlugin : Plugin(), SerialInputOutputManager.Listener {
    private val ACTION_USB_PERMISSION = "com.sparkbridge.studio.USB_PERMISSION"
    private val executor = Executors.newSingleThreadExecutor()

    private var usbManager: UsbManager? = null
    private var serialPort: UsbSerialPort? = null
    private var ioManager: SerialInputOutputManager? = null
    private var pendingPermissionCall: PluginCall? = null
    private var pendingConnectOptions: JSObject? = null

    private val usbReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == ACTION_USB_PERMISSION) {
                val granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
                val device: UsbDevice? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(UsbManager.EXTRA_DEVICE)
                }

                val call = pendingPermissionCall
                val options = pendingConnectOptions
                pendingPermissionCall = null
                pendingConnectOptions = null

                if (call != null) {
                    if (granted && device != null) {
                        if (options != null) {
                            openDevice(device, options, call)
                        } else {
                            val result = JSObject()
                            result.put("granted", true)
                            result.put("deviceId", device.deviceId.toString())
                            call.resolve(result)
                        }
                    } else {
                        emitStatus("error", "USB permission denied by user.")
                        call.reject("USB permission denied.")
                    }
                }
            } else if (intent.action == UsbManager.ACTION_USB_DEVICE_DETACHED) {
                closePort()
                emitStatus("disconnected", null)
            }
        }
    }

    override fun load() {
        super.load()
        usbManager = context.getSystemService(Context.USB_SERVICE) as UsbManager
        val filter = IntentFilter().apply {
            addAction(ACTION_USB_PERMISSION)
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(usbReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            context.registerReceiver(usbReceiver, filter)
        }
    }

    override fun handleOnDestroy() {
        try {
            context.unregisterReceiver(usbReceiver)
        } catch (_: IllegalArgumentException) {
            // Receiver already unregistered
        }
        closePort()
        executor.shutdownNow()
        super.handleOnDestroy()
    }

    @PluginMethod
    fun listDevices(call: PluginCall) {
        val manager = usbManager ?: run {
            call.reject("UsbManager is unavailable.")
            return
        }
        val drivers: List<UsbSerialDriver> = UsbSerialProber.getDefaultProber().findAllDrivers(manager)
        val devicesArray = JSArray()
        for (driver in drivers) {
            val device = driver.device
            val obj = JSObject()
            obj.put("id", device.deviceId.toString())
            obj.put("name", device.productName ?: device.deviceName)
            obj.put("vid", String.format("0x%04X", device.vendorId))
            obj.put("pid", String.format("0x%04X", device.productId))
            obj.put("manufacturer", device.manufacturerName ?: "")
            devicesArray.put(obj)
        }
        val ret = JSObject()
        ret.put("devices", devicesArray)
        call.resolve(ret)
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        val manager = usbManager ?: run {
            call.reject("UsbManager is unavailable.")
            return
        }
        val deviceId = call.getString("deviceId")
        val driver = findDriver(manager, deviceId)
        if (driver == null) {
            call.reject("No matching USB serial device found.")
            return
        }
        if (manager.hasPermission(driver.device)) {
            val ret = JSObject()
            ret.put("granted", true)
            ret.put("deviceId", driver.device.deviceId.toString())
            call.resolve(ret)
            return
        }
        pendingPermissionCall = call
        pendingConnectOptions = null
        requestUsbPermission(manager, driver.device)
    }

    @PluginMethod
    fun connect(call: PluginCall) {
        val manager = usbManager ?: run {
            call.reject("UsbManager is unavailable.")
            return
        }
        val deviceId = call.getString("deviceId")
        val driver = findDriver(manager, deviceId)
        if (driver == null) {
            call.reject("No compatible USB serial device found.")
            return
        }

        if (!manager.hasPermission(driver.device)) {
            pendingPermissionCall = call
            pendingConnectOptions = call.data
            requestUsbPermission(manager, driver.device)
            return
        }

        openDevice(driver.device, call.data, call)
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        closePort()
        emitStatus("disconnected", null)
        call.resolve()
    }

    @PluginMethod
    fun write(call: PluginCall) {
        val port = serialPort ?: run {
            call.reject("USB serial port is not open.")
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
            port.write(bytes, 1000)
            call.resolve()
        } catch (e: IOException) {
            call.reject("Failed to write to USB serial port: ${e.message}", e)
        }
    }

    @PluginMethod
    fun setDtrRts(call: PluginCall) {
        val port = serialPort ?: run {
            call.reject("USB serial port is not open.")
            return
        }
        try {
            if (call.hasOption("dtr")) {
                port.dtr = call.getBoolean("dtr", false) ?: false
            }
            if (call.hasOption("rts")) {
                port.rts = call.getBoolean("rts", false) ?: false
            }
            call.resolve()
        } catch (e: IOException) {
            call.reject("Failed to set DTR/RTS lines: ${e.message}", e)
        }
    }

    private fun findDriver(manager: UsbManager, deviceId: String?): UsbSerialDriver? {
        val drivers = UsbSerialProber.getDefaultProber().findAllDrivers(manager)
        if (drivers.isEmpty()) return null
        if (deviceId.isNullOrBlank()) return drivers.first()
        return drivers.firstOrNull { it.device.deviceId.toString() == deviceId }
    }

    private fun requestUsbPermission(manager: UsbManager, device: UsbDevice) {
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val intent = PendingIntent.getBroadcast(context, 0, Intent(ACTION_USB_PERMISSION), flags)
        manager.requestPermission(device, intent)
    }

    private fun openDevice(device: UsbDevice, options: JSObject, call: PluginCall) {
        val manager = usbManager ?: run {
            call.reject("UsbManager is unavailable.")
            return
        }
        val driver = UsbSerialProber.getDefaultProber().probeDevice(device) ?: run {
            call.reject("No USB serial driver found for device.")
            return
        }
        val connection = manager.openDevice(driver.device) ?: run {
            call.reject("Failed to open USB device connection.")
            return
        }

        val baudRate = options.optInt("baudRate", 115200)
        val dataBits = options.optInt("dataBits", UsbSerialPort.DATABITS_8)
        val stopBits = options.optInt("stopBits", UsbSerialPort.STOPBITS_1)
        val parity = options.optInt("parity", UsbSerialPort.PARITY_NONE)

        try {
            closePort()
            val port = driver.ports[0]
            port.open(connection)
            port.setParameters(baudRate, dataBits, stopBits, parity)
            port.dtr = true
            port.rts = false

            serialPort = port
            ioManager = SerialInputOutputManager(port, this).also {
                executor.submit(it)
            }
            emitStatus("connected", null)
            call.resolve()
        } catch (e: IOException) {
            closePort()
            emitStatus("error", e.message)
            call.reject("Failed to open USB serial port: ${e.message}", e)
        }
    }

    private fun closePort() {
        ioManager?.listener = null
        ioManager?.stop()
        ioManager = null
        try {
            serialPort?.close()
        } catch (_: IOException) {
            // Ignore close errors
        }
        serialPort = null
    }

    override fun onNewData(data: ByteArray) {
        val payload = JSObject()
        payload.put("data", String(data, StandardCharsets.UTF_8))
        payload.put("base64", Base64.encodeToString(data, Base64.NO_WRAP))
        notifyListeners("data", payload)
    }

    override fun onRunError(e: Exception) {
        closePort()
        emitStatus("error", e.message ?: "USB serial read error")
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
