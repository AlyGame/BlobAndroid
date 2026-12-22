package eco.blob.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.util.Base64
import android.view.MotionEvent
import android.view.Surface
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Full-screen native CameraX modal for Android.
 *
 * Uses PreviewView + ProcessCameraProvider bound to lifecycle with Preview,
 * ImageCapture, and ImageAnalysis running on a background ExecutorService.
 * Never obscured by an opaque WebView or modal backdrop.
 */
class NativeCameraActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_UPLOAD_LABEL = "uploadLabel"
        const val EXTRA_CAPTURE_LABEL = "captureLabel"
        const val EXTRA_CLOSE_LABEL = "closeLabel"
        const val EXTRA_PERMISSION_DENIED_TEXT = "permissionDeniedText"
        const val EXTRA_OPEN_SETTINGS_LABEL = "openSettingsLabel"
        const val EXTRA_DETECTION_INTERVAL_MS = "detectionIntervalMs"

        const val RESULT_IMAGE_PATH = "imagePath"
        const val RESULT_IMAGE_WIDTH = "imageWidth"
        const val RESULT_IMAGE_HEIGHT = "imageHeight"
        const val RESULT_SOURCE = "source"
        const val RESULT_CONFIDENCE = "confidence"
        const val RESULT_IS_LOCKED = "isLocked"

        @Volatile
        var activeInstance: NativeCameraActivity? = null
    }

    private lateinit var previewView: PreviewView
    private lateinit var flashOverlay: View
    private lateinit var permissionFallback: LinearLayout
    private lateinit var permissionText: TextView
    private lateinit var openSettingsButton: Button
    private lateinit var shutterButton: FrameLayout
    private lateinit var shutterInner: View
    private lateinit var closeButton: FrameLayout
    private lateinit var captureLabel: TextView
    private lateinit var topBar: LinearLayout
    private lateinit var bottomBar: LinearLayout

    private lateinit var hapticsEngine: WasteHapticsEngine
    private lateinit var cameraExecutor: ExecutorService

    private var cameraProvider: ProcessCameraProvider? = null
    private var imageCapture: ImageCapture? = null
    private var imageAnalysis: ImageAnalysis? = null

    private var detectionIntervalMs: Long = 140L // ~7 Hz (within 5–10 Hz)
    private var lastFrameEmitMs: Long = 0L
    private var isCapturing: Boolean = false
    private var currentConfidence: Float = 0f
    private var currentIsLocked: Boolean = false

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            permissionFallback.visibility = View.GONE
            shutterButton.isEnabled = true
            shutterButton.alpha = 1f
            startCamera()
        } else {
            showPermissionFallback()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_native_camera)

        activeInstance = this
        cameraExecutor = Executors.newSingleThreadExecutor()

        bindViews()
        applyWindowInsets()
        applyLocalizedLabels()

        hapticsEngine = WasteHapticsEngine(this, window.decorView)
        detectionIntervalMs = intent.getLongExtra(EXTRA_DETECTION_INTERVAL_MS, 140L)
            .coerceIn(100L, 250L)

        // Use compatible TextureView-backed implementation for rock-solid rendering
        // across emulators, WebView transitions, and Android GPUs (avoids black frames).
        previewView.implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        previewView.scaleType = PreviewView.ScaleType.FILL_CENTER

        setupListeners()

        if (hasCameraPermission()) {
            permissionFallback.visibility = View.GONE
            startCamera()
        } else {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    override fun onResume() {
        super.onResume()
        activeInstance = this
        if (hasCameraPermission() && cameraProvider == null) {
            startCamera()
        }
    }

    override fun onPause() {
        hapticsEngine.stop()
        super.onPause()
    }

    override fun onDestroy() {
        if (activeInstance === this) {
            activeInstance = null
        }
        hapticsEngine.stop()
        try {
            cameraProvider?.unbindAll()
        } catch (_: Exception) {
        }
        cameraExecutor.shutdown()
        super.onDestroy()
    }

    fun updateDetectionState(confidence: Float, isLocked: Boolean) {
        val clamped = confidence.coerceIn(0f, 1f)
        runOnUiThread {
            if (isFinishing || isDestroyed) return@runOnUiThread
            currentConfidence = clamped
            currentIsLocked = isLocked
        }
    }

    fun dismissCleanly() {
        runOnUiThread {
            if (isFinishing || isDestroyed) return@runOnUiThread
            setResult(RESULT_CANCELED)
            finish()
        }
    }

    private fun bindViews() {
        previewView = findViewById(R.id.cameraPreviewView)
        flashOverlay = findViewById(R.id.flashOverlay)
        permissionFallback = findViewById(R.id.permissionFallback)
        permissionText = findViewById(R.id.permissionText)
        openSettingsButton = findViewById(R.id.openSettingsButton)
        shutterButton = findViewById(R.id.shutterButton)
        shutterInner = findViewById(R.id.shutterInner)
        closeButton = findViewById(R.id.closeButton)
        captureLabel = findViewById(R.id.captureLabel)
        topBar = findViewById(R.id.topBar)
        bottomBar = findViewById(R.id.bottomBar)
    }

    private fun applyWindowInsets() {
        val density = resources.displayMetrics.density
        val baseTopPad = (16 * density).roundToInt()
        val baseSidePad = (20 * density).roundToInt()
        val baseBottomPad = (30 * density).roundToInt()

        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.cameraRoot)) { _, insets ->
            val sysBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            topBar.setPadding(
                baseSidePad + sysBars.left,
                baseTopPad + sysBars.top,
                baseSidePad + sysBars.right,
                0
            )
            bottomBar.setPadding(
                sysBars.left,
                0,
                sysBars.right,
                baseBottomPad + sysBars.bottom
            )
            insets
        }
    }

    private fun applyLocalizedLabels() {
        captureLabel.text = intent.getStringExtra(EXTRA_CAPTURE_LABEL) ?: "Fotografiază zona"
        closeButton.contentDescription = intent.getStringExtra(EXTRA_CLOSE_LABEL) ?: "Închide"
        permissionText.text = intent.getStringExtra(EXTRA_PERMISSION_DENIED_TEXT)
            ?: "Permite accesul la cameră pentru scanare."
        openSettingsButton.text = intent.getStringExtra(EXTRA_OPEN_SETTINGS_LABEL) ?: "Deschide Setările"
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun setupListeners() {
        closeButton.setOnClickListener {
            hapticsEngine.stop()
            setResult(RESULT_CANCELED)
            finish()
        }

        openSettingsButton.setOnClickListener {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", packageName, null)
            }
            startActivity(intent)
        }

        shutterButton.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    shutterInner.animate().scaleX(0.88f).scaleY(0.88f).setDuration(90).start()
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    shutterInner.animate().scaleX(1f).scaleY(1f).setDuration(120).start()
                }
            }
            false
        }

        shutterButton.setOnClickListener {
            if (!isCapturing && hasCameraPermission()) {
                capturePhoto()
            }
        }
    }

    private fun hasCameraPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun showPermissionFallback() {
        permissionFallback.visibility = View.VISIBLE
        shutterButton.isEnabled = false
        shutterButton.alpha = 0.45f
    }

    private fun startCamera() {
        val providerFuture = ProcessCameraProvider.getInstance(this)
        providerFuture.addListener({
            try {
                val provider = providerFuture.get()
                cameraProvider = provider

                val rotation = previewView.display?.rotation ?: Surface.ROTATION_0

                val preview = Preview.Builder()
                    .setTargetRotation(rotation)
                    .build()
                    .also { it.surfaceProvider = previewView.surfaceProvider }

                val capture = ImageCapture.Builder()
                    .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                    .setTargetRotation(rotation)
                    .build()
                imageCapture = capture

                val analysis = ImageAnalysis.Builder()
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
                    .setTargetRotation(rotation)
                    .build()
                analysis.setAnalyzer(cameraExecutor) { imageProxy ->
                    analyzeFrameThrottled(imageProxy)
                }
                imageAnalysis = analysis

                val selector = if (provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) {
                    CameraSelector.DEFAULT_BACK_CAMERA
                } else {
                    CameraSelector.DEFAULT_FRONT_CAMERA
                }

                provider.unbindAll()
                provider.bindToLifecycle(this, selector, preview, capture, analysis)
            } catch (_: Exception) {
                showPermissionFallback()
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun analyzeFrameThrottled(imageProxy: ImageProxy) {
        try {
            val now = SystemClock.elapsedRealtime()
            if (now - lastFrameEmitMs < detectionIntervalMs) {
                return
            }
            lastFrameEmitMs = now

            val bitmap = imageProxyToUprightBitmap(imageProxy, maxSide = 320) ?: return
            val stream = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 48, stream)
            val base64 = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)

            NativeCameraPlugin.emitFrameForDetection(
                "data:image/jpeg;base64,$base64",
                bitmap.width,
                bitmap.height
            )
            bitmap.recycle()
        } catch (_: Exception) {
        } finally {
            imageProxy.close()
        }
    }

    private fun imageProxyToUprightBitmap(imageProxy: ImageProxy, maxSide: Int): Bitmap? {
        val raw = imageProxy.toBitmap()
        val rotation = imageProxy.imageInfo.rotationDegrees
        val matrix = Matrix()
        if (rotation != 0) {
            matrix.postRotate(rotation.toFloat())
        }
        val longest = max(raw.width, raw.height).toFloat()
        if (longest > maxSide && longest > 0f) {
            val scale = maxSide / longest
            matrix.postScale(scale, scale)
        }
        val transformed = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
        if (transformed !== raw) {
            raw.recycle()
        }
        return transformed
    }

    private fun capturePhoto() {
        val capture = imageCapture ?: return
        isCapturing = true
        shutterButton.isEnabled = false
        shutterInner.setBackgroundResource(R.drawable.bg_shutter_inner)
        hapticsEngine.startScanFeedback()

        flashOverlay.animate().alpha(0.32f).setDuration(60).withEndAction {
            flashOverlay.animate().alpha(0f).setDuration(140).start()
        }.start()

        val tempFile = File(cacheDir, "blob_capture_${System.currentTimeMillis()}.jpg")
        val outputOptions = ImageCapture.OutputFileOptions.Builder(tempFile).build()

        capture.takePicture(
            outputOptions,
            cameraExecutor,
            object : ImageCapture.OnImageSavedCallback {
                override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
                    val saved = normalizeAndCompressFile(tempFile, maxSide = 1280)
                    runOnUiThread {
                        if (saved != null) {
                            finishWithResult(saved.first, saved.second, saved.third, "camera")
                        } else {
                            resetShutterUi()
                        }
                    }
                }

                override fun onError(exception: ImageCaptureException) {
                    runOnUiThread { resetShutterUi() }
                }
            }
        )
    }

    private fun normalizeAndCompressFile(file: File, maxSide: Int): Triple<String, Int, Int>? {
        return try {
            val raw = BitmapFactory.decodeFile(file.absolutePath) ?: return null
            val rotation = try {
                when (ExifInterface(file.absolutePath).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL
                )) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } catch (_: Exception) {
                0f
            }

            val normalized = transformBitmap(raw, rotation, maxSide)
            FileOutputStream(file).use { fos ->
                normalized.compress(Bitmap.CompressFormat.JPEG, 82, fos)
            }
            val result = Triple(file.absolutePath, normalized.width, normalized.height)
            normalized.recycle()
            result
        } catch (_: Exception) {
            null
        }
    }

    private fun transformBitmap(source: Bitmap, rotationDegrees: Float, maxSide: Int): Bitmap {
        val matrix = Matrix()
        if (rotationDegrees != 0f) {
            matrix.postRotate(rotationDegrees)
        }
        val longest = max(source.width, source.height).toFloat()
        if (longest > maxSide && longest > 0f) {
            val scale = min(1f, maxSide / longest)
            matrix.postScale(scale, scale)
        }
        val out = Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
        if (out !== source) {
            source.recycle()
        }
        return out
    }

    private fun resetShutterUi() {
        isCapturing = false
        shutterButton.isEnabled = true
        shutterInner.setBackgroundResource(R.drawable.bg_shutter_inner)
    }

    private fun finishWithResult(path: String, width: Int, height: Int, source: String) {
        val data = Intent().apply {
            putExtra(RESULT_IMAGE_PATH, path)
            putExtra(RESULT_IMAGE_WIDTH, width)
            putExtra(RESULT_IMAGE_HEIGHT, height)
            putExtra(RESULT_SOURCE, source)
            putExtra(RESULT_CONFIDENCE, currentConfidence)
            putExtra(RESULT_IS_LOCKED, currentIsLocked)
        }
        setResult(RESULT_OK, data)
        finish()
    }
}
