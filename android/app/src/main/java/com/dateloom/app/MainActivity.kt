package com.dateloom.app

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(CalendarFilesPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
