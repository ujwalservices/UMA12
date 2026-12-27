package com.uma.assistant

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.os.Handler
import android.os.Looper
import android.service.wallpaper.WallpaperService
import android.view.SurfaceHolder
import kotlin.math.sin

/**
 * Android Live WallpaperService so Uma can float on the OS home/lock screen.
 * Replace the center circle glow with your exported Uma bitmap/WebP frames or
 * Live2D/OpenGL renderer inside drawFrame().
 */
class UmaWallpaperService : WallpaperService() {
    override fun onCreateEngine(): Engine = UmaEngine()

    inner class UmaEngine : Engine() {
        private val handler = Handler(Looper.getMainLooper())
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private var visible = false
        private var tick = 0f

        private val drawRunnable = object : Runnable {
            override fun run() {
                drawFrame()
                if (visible) handler.postDelayed(this, 33L) // ~30 fps battery-safe
            }
        }

        override fun onVisibilityChanged(visible: Boolean) {
            this.visible = visible
            if (visible) handler.post(drawRunnable)
            else handler.removeCallbacks(drawRunnable)
        }

        override fun onSurfaceDestroyed(holder: SurfaceHolder) {
            visible = false
            handler.removeCallbacks(drawRunnable)
            super.onSurfaceDestroyed(holder)
        }

        private fun drawFrame() {
            val holder = surfaceHolder
            var canvas: Canvas? = null
            try {
                canvas = holder.lockCanvas() ?: return
                val w = canvas.width.toFloat()
                val h = canvas.height.toFloat()
                tick += 0.05f

                // Twilight plum-obsidian silk backdrop
                canvas.drawColor(Color.parseColor("#0f0c18"))

                // Breathing ambient glow synced to Uma's accent color
                val floatY = h * 0.48f + sin(tick.toDouble()).toFloat() * 24f
                paint.shader = RadialGradient(
                    w * 0.5f,
                    floatY,
                    w * 0.58f,
                    intArrayOf(Color.parseColor("#55b6a5e8"), Color.TRANSPARENT),
                    null,
                    Shader.TileMode.CLAMP
                )
                canvas.drawRect(0f, 0f, w, h, paint)
                paint.shader = null

                // Ambient silk-dust sparkles
                paint.color = Color.parseColor("#b6a5e8")
                for (i in 0 until 20) {
                    val px = ((i * 97 + (tick * 12).toInt()) % 100) / 100f * w
                    val py = ((i * 53 - (tick * 18).toInt()) % 100 + 100) % 100 / 100f * h
                    paint.alpha = 60 + (i % 4) * 35
                    canvas.drawCircle(px, py, 3f + (i % 3) * 1.5f, paint)
                }
            } finally {
                canvas?.let {
                    try {
                        holder.unlockCanvasAndPost(it)
                    } catch (_: Exception) {
                        // Surface may have been destroyed while drawing.
                    }
                }
            }
        }
    }
}
