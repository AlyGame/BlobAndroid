package eco.blob.app

import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.HapticFeedbackConstants
import android.view.View

/**
 * Progressive haptic feedback engine for waste detection confidence and shutter capture.
 *
 * Escalation levels (mirrored with iOS WasteHapticsEngine):
 * - Level 0 (idle / scanning): silent
 * - Level 1 (low confidence / hint): ultra-light micro-tick
 * - Level 2 (medium confidence / tracking): short rhythmic pulse with increasing intensity
 * - Level 3 (high confidence / almost locked): brief rising ramp / building tension
 * - Level 4 (waste detected / lock confirmed): firm, unmistakable confirmation impact
 * - Shutter capture: distinct, crisp tactile snap
 */
class WasteHapticsEngine(context: Context, private val anchorView: View? = null) {

    enum class DetectionLevel(val value: Int) {
        IDLE(0),
        HINT(1),
        TRACKING(2),
        ALMOST_LOCKED(3),
        LOCKED(4);

        companion object {
            fun from(confidence: Float, isLocked: Boolean): DetectionLevel = when {
                isLocked || confidence >= 0.88f -> LOCKED
                confidence >= 0.68f -> ALMOST_LOCKED
                confidence >= 0.40f -> TRACKING
                confidence >= 0.15f -> HINT
                else -> IDLE
            }
        }
    }

    private val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        manager?.defaultVibrator
    } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }

    private val hasVibrator: Boolean
        get() = vibrator?.hasVibrator() == true

    private var lastTriggerTimeMs: Long = 0L
    private var lastLevel: DetectionLevel = DetectionLevel.IDLE
    private var hasFiredLockConfirmation = false

    fun resetState() {
        lastTriggerTimeMs = 0L
        lastLevel = DetectionLevel.IDLE
        hasFiredLockConfirmation = false
    }

    fun stop() {
        resetState()
        try {
            vibrator?.cancel()
        } catch (_: Exception) {
        }
    }

    fun updateDetectionState(confidence: Float, isLocked: Boolean) {
        val clamped = confidence.coerceIn(0f, 1f)
        val newLevel = DetectionLevel.from(clamped, isLocked)
        val now = SystemClock.elapsedRealtime()
        val elapsed = now - lastTriggerTimeMs

        // Re-arm lock confirmation once confidence drops below almostLocked
        if (newLevel.value < DetectionLevel.ALMOST_LOCKED.value) {
            hasFiredLockConfirmation = false
        }

        if (newLevel == DetectionLevel.IDLE) {
            lastLevel = DetectionLevel.IDLE
            return
        }

        if (newLevel == DetectionLevel.LOCKED) {
            if (!hasFiredLockConfirmation || elapsed >= 1200L) {
                if (!hasFiredLockConfirmation) {
                    hasFiredLockConfirmation = true
                    lastTriggerTimeMs = now
                    lastLevel = DetectionLevel.LOCKED
                    playLockConfirmation()
                }
            }
            return
        }

        val escalated = newLevel.value > lastLevel.value
        val cooldownMs = cooldownFor(newLevel)

        if ((escalated && elapsed >= 90L) || elapsed >= cooldownMs) {
            lastTriggerTimeMs = now
            lastLevel = newLevel
            when (newLevel) {
                DetectionLevel.IDLE -> Unit
                DetectionLevel.HINT -> playHintMicroTick(clamped)
                DetectionLevel.TRACKING -> playTrackingPulse(clamped)
                DetectionLevel.ALMOST_LOCKED -> playRisingRamp(clamped)
                DetectionLevel.LOCKED -> playLockConfirmation()
            }
        }
    }

    /** Single short vibration when a scan starts. */
    fun startScanFeedback() {
        val vib = vibrator ?: return
        if (!hasVibrator) return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vib.vibrate(VibrationEffect.createOneShot(60L, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vib.vibrate(60L)
            }
        } catch (_: Exception) {
        }
    }

    fun triggerShutterCapture() {
        if (!hasVibrator) {
            fallbackViewHaptic(HapticFeedbackConstants.KEYBOARD_TAP)
            return
        }
        val vib = vibrator ?: return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            vib.areAllPrimitivesSupported(
                VibrationEffect.Composition.PRIMITIVE_CLICK,
                VibrationEffect.Composition.PRIMITIVE_TICK
            )
        ) {
            val effect = VibrationEffect.startComposition()
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.95f)
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.45f, 45)
                .compose()
            vib.vibrate(effect)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK))
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vib.vibrate(VibrationEffect.createOneShot(26L, 210))
            return
        }

        @Suppress("DEPRECATION")
        vib.vibrate(24L)
    }

    private fun cooldownFor(level: DetectionLevel): Long = when (level) {
        DetectionLevel.IDLE -> 1500L
        DetectionLevel.HINT -> 650L
        DetectionLevel.TRACKING -> 420L
        DetectionLevel.ALMOST_LOCKED -> 360L
        DetectionLevel.LOCKED -> 900L
    }

    private fun playHintMicroTick(confidence: Float) {
        val t = ((confidence - 0.15f) / 0.25f).coerceIn(0f, 1f)
        val vib = vibrator
        if (vib == null || !hasVibrator) {
            fallbackViewHaptic(HapticFeedbackConstants.CLOCK_TICK)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val prim = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_LOW_TICK)
            ) {
                VibrationEffect.Composition.PRIMITIVE_LOW_TICK
            } else {
                VibrationEffect.Composition.PRIMITIVE_TICK
            }
            if (vib.areAllPrimitivesSupported(prim)) {
                val effect = VibrationEffect.startComposition()
                    .addPrimitive(prim, 0.18f + t * 0.16f)
                    .compose()
                vib.vibrate(effect)
                return
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK))
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val amp = (40 + (t * 35)).toInt().coerceIn(1, 255)
            vib.vibrate(VibrationEffect.createOneShot(10L, amp))
            return
        }

        fallbackViewHaptic(HapticFeedbackConstants.CLOCK_TICK)
    }

    private fun playTrackingPulse(confidence: Float) {
        val t = ((confidence - 0.40f) / 0.28f).coerceIn(0f, 1f)
        val vib = vibrator
        if (vib == null || !hasVibrator) {
            fallbackViewHaptic(HapticFeedbackConstants.VIRTUAL_KEY)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)
        ) {
            val delayMs = (75 - (t * 20)).toInt().coerceAtLeast(45)
            val effect = VibrationEffect.startComposition()
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.35f + t * 0.20f)
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.50f + t * 0.22f, delayMs)
                .compose()
            vib.vibrate(effect)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val amp1 = (85 + (t * 45)).toInt().coerceIn(1, 255)
            val amp2 = (120 + (t * 55)).toInt().coerceIn(1, 255)
            val gap = (65L - (t * 15).toLong()).coerceAtLeast(40L)
            val timings = longArrayOf(0L, 14L, gap, 18L)
            val amplitudes = intArrayOf(0, amp1, 0, amp2)
            vib.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1))
            return
        }

        @Suppress("DEPRECATION")
        vib.vibrate(longArrayOf(0L, 14L, 60L, 18L), -1)
    }

    private fun playRisingRamp(confidence: Float) {
        val t = ((confidence - 0.68f) / 0.20f).coerceIn(0f, 1f)
        val vib = vibrator
        if (vib == null || !hasVibrator) {
            fallbackViewHaptic(HapticFeedbackConstants.LONG_PRESS)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            vib.areAllPrimitivesSupported(
                VibrationEffect.Composition.PRIMITIVE_QUICK_RISE,
                VibrationEffect.Composition.PRIMITIVE_CLICK
            )
        ) {
            val effect = VibrationEffect.startComposition()
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_QUICK_RISE, 0.55f + t * 0.30f)
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 0.72f + t * 0.22f, 20)
                .compose()
            vib.vibrate(effect)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val timings = longArrayOf(0L, 32L, 32L, 32L, 28L)
            val peak = (175 + (t * 65)).toInt().coerceIn(1, 255)
            val amplitudes = intArrayOf(0, 75, 125, peak - 20, peak)
            vib.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1))
            return
        }

        @Suppress("DEPRECATION")
        vib.vibrate(longArrayOf(0L, 25L, 20L, 40L), -1)
    }

    private fun playLockConfirmation() {
        val vib = vibrator
        if (vib == null || !hasVibrator) {
            fallbackViewHaptic(HapticFeedbackConstants.CONFIRM)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            vib.areAllPrimitivesSupported(
                VibrationEffect.Composition.PRIMITIVE_CLICK,
                VibrationEffect.Composition.PRIMITIVE_THUD
            )
        ) {
            val effect = VibrationEffect.startComposition()
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, 1.0f)
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_THUD, 0.90f, 70)
                .compose()
            vib.vibrate(effect)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_HEAVY_CLICK))
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val timings = longArrayOf(0L, 45L, 55L, 35L)
            val amplitudes = intArrayOf(0, 255, 0, 205)
            vib.vibrate(VibrationEffect.createWaveform(timings, amplitudes, -1))
            return
        }

        @Suppress("DEPRECATION")
        vib.vibrate(longArrayOf(0L, 45L, 55L, 35L), -1)
    }

    private fun fallbackViewHaptic(constant: Int) {
        try {
            anchorView?.performHapticFeedback(constant)
        } catch (_: Exception) {
        }
    }
}
