package eco.blob.app

import android.app.Activity
import android.content.Intent
import android.util.Base64
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

@CapacitorPlugin(name = "NativeCamera")
class NativeCameraPlugin : Plugin() {

    companion object {
        @Volatile
        private var activePlugin: NativeCameraPlugin? = null

        fun emitFrameForDetection(imageDataUrl: String, width: Int, height: Int) {
            val plugin = activePlugin ?: return
            val payload = JSObject().apply {
                put("image", imageDataUrl)
                put("width", width)
                put("height", height)
            }
            plugin.notifyListeners("frameForDetection", payload)
        }
    }

    override fun load() {
        super.load()
        activePlugin = this
    }

    override fun handleOnDestroy() {
        if (activePlugin === this) {
            activePlugin = null
        }
        super.handleOnDestroy()
    }

    @PluginMethod
    fun open(call: PluginCall) {
        activePlugin = this
        val intent = Intent(context, NativeCameraActivity::class.java).apply {
            call.getString("uploadLabel")?.let { putExtra(NativeCameraActivity.EXTRA_UPLOAD_LABEL, it) }
            call.getString("captureLabel")?.let { putExtra(NativeCameraActivity.EXTRA_CAPTURE_LABEL, it) }
            call.getString("closeLabel")?.let { putExtra(NativeCameraActivity.EXTRA_CLOSE_LABEL, it) }
            call.getString("permissionDeniedText")?.let { putExtra(NativeCameraActivity.EXTRA_PERMISSION_DENIED_TEXT, it) }
            call.getString("openSettingsLabel")?.let { putExtra(NativeCameraActivity.EXTRA_OPEN_SETTINGS_LABEL, it) }
            call.getDouble("detectionIntervalMs")?.let {
                putExtra(NativeCameraActivity.EXTRA_DETECTION_INTERVAL_MS, it.toLong())
            }
        }
        startActivityForResult(call, intent, "handleCameraResult")
    }

    @PluginMethod
    fun updateDetectionState(call: PluginCall) {
        val confidence = call.getFloat("confidence") ?: 0f
        val isLocked = call.getBoolean("isLocked") ?: false
        NativeCameraActivity.activeInstance?.updateDetectionState(confidence, isLocked)
        call.resolve()
    }

    @PluginMethod
    fun dismiss(call: PluginCall) {
        NativeCameraActivity.activeInstance?.dismissCleanly()
        call.resolve()
    }

    @ActivityCallback
    private fun handleCameraResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return

        if (result.resultCode != Activity.RESULT_OK || result.data == null) {
            call.resolve(JSObject().apply { put("cancelled", true) })
            return
        }

        val data = result.data ?: return
        val path = data.getStringExtra(NativeCameraActivity.RESULT_IMAGE_PATH)
        if (path.isNullOrEmpty()) {
            call.resolve(JSObject().apply { put("cancelled", true) })
            return
        }

        try {
            val file = File(path)
            val bytes = file.readBytes()
            val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            file.delete()

            val response = JSObject().apply {
                put("cancelled", false)
                put("image", "data:image/jpeg;base64,$base64")
                put("width", data.getIntExtra(NativeCameraActivity.RESULT_IMAGE_WIDTH, 0))
                put("height", data.getIntExtra(NativeCameraActivity.RESULT_IMAGE_HEIGHT, 0))
                put("source", data.getStringExtra(NativeCameraActivity.RESULT_SOURCE) ?: "camera")
                put("confidence", data.getFloatExtra(NativeCameraActivity.RESULT_CONFIDENCE, 0f).toDouble())
                put("isLocked", data.getBooleanExtra(NativeCameraActivity.RESULT_IS_LOCKED, false))
            }
            call.resolve(response)
        } catch (e: Exception) {
            call.reject("Failed to read captured image: ${e.message}")
        }
    }
}
