package com.uma.assistant

import android.Manifest
import android.app.WallpaperManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.net.URLEncoder

@CapacitorPlugin(name = "UmaDevice")
class UmaDevicePlugin : Plugin() {

    @PluginMethod
    fun startFloatingOverlay(call: PluginCall) {
        val ctx = context
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(ctx)) {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${ctx.packageName}")
            ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            ctx.startActivity(intent)
            call.resolve(JSObject().apply {
                put("started", false)
                put("needsPermission", true)
                put("message", "Enable 'Display over other apps' for Uma, then tap again.")
            })
            return
        }

        val intent = Intent(ctx, UmaOverlayService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(intent)
        } else {
            ctx.startService(intent)
        }
        call.resolve(JSObject().put("started", true))
    }

    @PluginMethod
    fun stopFloatingOverlay(call: PluginCall) {
        context.stopService(Intent(context, UmaOverlayService::class.java))
        call.resolve(JSObject().put("stopped", true))
    }

    @PluginMethod
    fun openWallpaperPicker(call: PluginCall) {
        try {
            val intent = Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER).apply {
                putExtra(
                    WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT,
                    ComponentName(context, UmaWallpaperService::class.java)
                )
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            call.resolve(JSObject().put("opened", true))
        } catch (e: Exception) {
            call.reject("Live wallpaper picker unavailable on this device: ${e.message}")
        }
    }

    @PluginMethod
    fun placeCall(call: PluginCall) {
        val phone = call.getString("phone")?.replace(Regex("[^\\d+]"), "") ?: ""
        if (phone.length < 7) {
            call.reject("Valid phone number is required.")
            return
        }
        val hasCallPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.CALL_PHONE
        ) == PackageManager.PERMISSION_GRANTED

        val action = if (hasCallPerm) Intent.ACTION_CALL else Intent.ACTION_DIAL
        val intent = Intent(action, Uri.parse("tel:$phone")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().apply {
            put("placed", hasCallPerm)
            put("dialerOpened", !hasCallPerm)
        })
    }

    @PluginMethod
    fun sendWhatsApp(call: PluginCall) {
        val rawPhone = call.getString("phone")?.replace(Regex("\\D"), "") ?: ""
        val phone = if (rawPhone.length == 10) "91$rawPhone" else rawPhone
        val message = call.getString("message") ?: ""
        val encoded = URLEncoder.encode(message, "UTF-8")

        val uri = if (phone.length >= 10) {
            Uri.parse("whatsapp://send?phone=$phone&text=$encoded")
        } else {
            Uri.parse("whatsapp://send?text=$encoded")
        }
        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            setPackage("com.whatsapp")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(intent)
            call.resolve(JSObject().put("opened", true))
        } catch (_: Exception) {
            val webIntent = Intent(
                Intent.ACTION_VIEW,
                Uri.parse(if (phone.length >= 10) "https://wa.me/$phone?text=$encoded" else "https://wa.me/?text=$encoded")
            ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            context.startActivity(webIntent)
            call.resolve(JSObject().put("opened", true).put("fallback", true))
        }
    }

    @PluginMethod
    fun openApp(call: PluginCall) {
        val appKey = (call.getString("app") ?: "").lowercase()
        val packageMap = mapOf(
            "whatsapp" to "com.whatsapp",
            "youtube" to "com.google.android.youtube",
            "instagram" to "com.instagram.android",
            "maps" to "com.google.android.apps.maps",
            "google maps" to "com.google.android.apps.maps",
            "gmail" to "com.google.android.gm",
            "spotify" to "com.spotify.music",
            "calendar" to "com.google.android.calendar"
        )
        val pkg = packageMap[appKey] ?: appKey
        val launchIntent = context.packageManager.getLaunchIntentForPackage(pkg)
        if (launchIntent != null) {
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(launchIntent)
            call.resolve(JSObject().put("opened", true).put("package", pkg))
        } else {
            call.resolve(JSObject().put("opened", false).put("package", pkg))
        }
    }

    @PluginMethod
    fun toggleFlashlight(call: PluginCall) {
        val enable = call.getBoolean("enabled", false) ?: false
        try {
            val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val cameraId = cm.cameraIdList.firstOrNull()
            if (cameraId == null) {
                call.reject("No camera flash found on this device.")
                return
            }
            cm.setTorchMode(cameraId, enable)
            call.resolve(JSObject().put("enabled", enable))
        } catch (e: Exception) {
            call.reject("Could not toggle flashlight: ${e.message}")
        }
    }
}
