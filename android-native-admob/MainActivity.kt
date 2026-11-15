package com.cminventorywallet.app

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(CMInventoryAdMobPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
