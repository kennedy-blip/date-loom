package com.dateloom.app

import android.content.ClipData
import android.content.Intent
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

/** Shares private cache exports without broad filesystem permissions. */
@CapacitorPlugin(name = "CalendarFiles")
class CalendarFilesPlugin : Plugin() {
    @PluginMethod
    fun shareFile(call: PluginCall) {
        val name = call.getString("name") ?: "date-loom.ics"
        val content = call.getString("content")
        if (!Regex("[a-zA-Z0-9._-]{1,100}").matches(name) || name.startsWith(".") ||
            content == null || content.toByteArray(Charsets.UTF_8).size > 5 * 1024 * 1024) {
            call.reject("Invalid export name or content (maximum 5 MB)")
            return
        }
        val mime = when {
            name.endsWith(".ics") -> "text/calendar"
            name.endsWith(".json") -> "application/json"
            else -> "text/plain"
        }
        activity.runOnUiThread {
            try {
                val directory = File(context.cacheDir, "calendar-exports").apply { mkdirs() }
                // Each export gets its own directory so a second share cannot overwrite an open file.
                directory.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 86400000L }
                    ?.forEach { it.deleteRecursively() }
                val folder = File(directory, java.util.UUID.randomUUID().toString()).apply { mkdirs() }
                val file = File(folder, name).apply { writeText(content, Charsets.UTF_8) }
                val uri = FileProvider.getUriForFile(context, context.packageName + ".fileprovider", file)
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = mime
                    putExtra(Intent.EXTRA_STREAM, uri)
                    clipData = ClipData.newRawUri(name, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                activity.startActivity(Intent.createChooser(send, "Save or share calendar export"))
                call.resolve(JSObject().put("chooserOpened", true))
            } catch (error: Exception) {
                call.reject("Could not open Android export chooser", error)
            }
        }
    }
}
