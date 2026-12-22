package eco.blob.app

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.View
import android.view.animation.DecelerateInterpolator
import kotlin.math.min

/**
 * Center corner framing brackets that react visually to waste detection proximity and confidence:
 * - Subtle inward scaling as confidence rises (and crisp lock snap when locked)
 * - Smooth color transition from translucent white -> light lime -> vibrant green (#30D158)
 * - Dynamic stroke width and soft glow
 */
class CornerBracketsView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    private var currentConfidence: Float = 0f
    private var targetConfidence: Float = 0f
    private var isLocked: Boolean = false
    private var animator: ValueAnimator? = null

    private val density = resources.displayMetrics.density
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
        color = Color.argb(166, 255, 255, 255)
        strokeWidth = 2.6f * density
    }
    private val path = Path()

    init {
        setLayerType(LAYER_TYPE_SOFTWARE, null)
    }

    fun updateDetectionState(confidence: Float, locked: Boolean) {
        val clamped = confidence.coerceIn(0f, 1f)
        val lockChanged = locked != isLocked
        isLocked = locked
        targetConfidence = clamped

        animator?.cancel()
        val start = currentConfidence
        animator = ValueAnimator.ofFloat(start, clamped).apply {
            duration = if (lockChanged) 180L else 140L
            interpolator = DecelerateInterpolator()
            addUpdateListener { anim ->
                currentConfidence = anim.animatedValue as Float
                val targetScale = if (isLocked) 0.90f else (1.0f - currentConfidence * 0.08f)
                scaleX = targetScale
                scaleY = targetScale
                invalidate()
            }
            start()
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)

        val c = currentConfidence.coerceIn(0f, 1f)
        val locked = isLocked || c >= 0.88f

        val (strokeColor, glowAlpha, glowRadiusDp) = when {
            locked -> Triple(Color.rgb(48, 209, 88), 185, 11f)
            c >= 0.55f -> Triple(Color.rgb(132, 235, 152), 115, 6f)
            c >= 0.25f -> Triple(Color.argb(224, 255, 255, 255), 0, 0f)
            else -> Triple(Color.argb(166, 255, 255, 255), 0, 0f)
        }

        val strokeDp = if (locked || c >= 0.80f) 4.0f else (2.6f + c * 1.1f)
        paint.strokeWidth = strokeDp * density
        paint.color = strokeColor

        if (glowRadiusDp > 0f && glowAlpha > 0) {
            val glowColor = Color.argb(
                glowAlpha,
                Color.red(strokeColor),
                Color.green(strokeColor),
                Color.blue(strokeColor)
            )
            paint.setShadowLayer(glowRadiusDp * density, 0f, 0f, glowColor)
        } else {
            paint.clearShadowLayer()
        }

        val pad = 16f * density
        val left = pad
        val top = pad
        val right = width - pad
        val bottom = height - pad
        val w = right - left
        val h = bottom - top
        if (w <= 0f || h <= 0f) return

        val cornerLen = min((if (locked) 42f else 34f) * density, min(w, h) * 0.35f)
        val radius = min(18f * density, cornerLen * 0.65f)

        path.reset()

        // Top-left
        path.moveTo(left, top + cornerLen)
        path.lineTo(left, top + radius)
        path.quadTo(left, top, left + radius, top)
        path.lineTo(left + cornerLen, top)

        // Top-right
        path.moveTo(right - cornerLen, top)
        path.lineTo(right - radius, top)
        path.quadTo(right, top, right, top + radius)
        path.lineTo(right, top + cornerLen)

        // Bottom-right
        path.moveTo(right, bottom - cornerLen)
        path.lineTo(right, bottom - radius)
        path.quadTo(right, bottom, right - radius, bottom)
        path.lineTo(right - cornerLen, bottom)

        // Bottom-left
        path.moveTo(left + cornerLen, bottom)
        path.lineTo(left + radius, bottom)
        path.quadTo(left, bottom, left, bottom - radius)
        path.lineTo(left, bottom - cornerLen)

        canvas.drawPath(path, paint)
    }

    override fun onDetachedFromWindow() {
        animator?.cancel()
        animator = null
        super.onDetachedFromWindow()
    }
}
