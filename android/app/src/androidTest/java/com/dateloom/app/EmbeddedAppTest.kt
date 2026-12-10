package com.dateloom.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** Requires a connected device/emulator. Not a claim of device acceptance. */
@RunWith(AndroidJUnit4::class)
class EmbeddedAppTest {
    @Test
    fun correctPackageAndBundledCalendar() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        assertEquals("com.dateloom.app", context.packageName)
        val html = context.assets.open("public/index.html").bufferedReader().use { it.readText() }
        assertTrue(html.contains("id=\"app\""))
        assertTrue(context.assets.list("public/assets")!!.any { it.startsWith("index-") && it.endsWith(".js") })
    }
}
