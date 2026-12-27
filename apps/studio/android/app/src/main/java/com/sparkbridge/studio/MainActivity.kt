package com.sparkbridge.studio

import android.os.Bundle
import com.getcapacitor.BridgeActivity
import com.sparkbridge.studio.plugins.ClassicBluetoothPlugin
import com.sparkbridge.studio.plugins.MdnsDiscoveryPlugin
import com.sparkbridge.studio.plugins.UsbSerialPlugin
import com.sparkbridge.studio.plugins.WifiDirectPlugin

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(UsbSerialPlugin::class.java)
        registerPlugin(ClassicBluetoothPlugin::class.java)
        registerPlugin(WifiDirectPlugin::class.java)
        registerPlugin(MdnsDiscoveryPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
