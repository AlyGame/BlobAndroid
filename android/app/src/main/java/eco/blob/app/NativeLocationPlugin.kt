package eco.blob.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Native Android geolocation plugin so runtime location prompts are always
 * displayed by Android OS for "Blob" instead of the WebView origin ("https://localhost").
 */
@CapacitorPlugin(
    name = "NativeLocation",
    permissions = [
        Permission(
            alias = "location",
            strings = [
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ]
        )
    ]
)
class NativeLocationPlugin : Plugin() {

    private val mainHandler = Handler(Looper.getMainLooper())

    @PluginMethod
    fun getCurrentPosition(call: PluginCall) {
        if (hasLocationPermission()) {
            fetchCurrentLocation(call)
        } else {
            requestPermissionForAlias("location", call, "handleLocationPermission")
        }
    }

    @PermissionCallback
    private fun handleLocationPermission(call: PluginCall) {
        if (hasLocationPermission()) {
            fetchCurrentLocation(call)
        } else {
            call.reject("Location permission denied")
        }
    }

    private fun hasLocationPermission(): Boolean {
        return getPermissionState("location") == PermissionState.GRANTED ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) ==
            android.content.pm.PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            android.content.pm.PackageManager.PERMISSION_GRANTED
    }

    @SuppressLint("MissingPermission")
    private fun fetchCurrentLocation(call: PluginCall) {
        val locationManager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (locationManager == null) {
            call.reject("Location service unavailable")
            return
        }

        val timeoutMs = (call.getInt("timeoutMs") ?: 4500).coerceIn(1500, 10000).toLong()
        val maxAgeMs = 120_000L // 2 minutes for instant smooth UX
        val nowMs = System.currentTimeMillis()

        val bestCached = getBestLastKnownLocation(locationManager)
        if (bestCached != null && (nowMs - bestCached.time) <= maxAgeMs) {
            resolveLocation(call, bestCached)
            return
        }

        val providers = listOf(
            LocationManager.NETWORK_PROVIDER,
            LocationManager.GPS_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        ).filter { provider ->
            try {
                locationManager.isProviderEnabled(provider)
            } catch (_: Exception) {
                false
            }
        }

        if (providers.isEmpty()) {
            if (bestCached != null) {
                resolveLocation(call, bestCached)
            } else {
                call.reject("No location provider enabled")
            }
            return
        }

        val settled = AtomicBoolean(false)
        val cancellationSignal = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            CancellationSignal()
        } else {
            null
        }
        var legacyListener: LocationListener? = null

        val timeoutRunnable = Runnable {
            if (settled.compareAndSet(false, true)) {
                cancellationSignal?.cancel()
                legacyListener?.let {
                    try {
                        locationManager.removeUpdates(it)
                    } catch (_: Exception) {
                    }
                }
                if (bestCached != null) {
                    resolveLocation(call, bestCached)
                } else {
                    call.reject("Location request timed out")
                }
            }
        }
        mainHandler.postDelayed(timeoutRunnable, timeoutMs)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val primaryProvider = providers.first()
            try {
                locationManager.getCurrentLocation(
                    primaryProvider,
                    cancellationSignal,
                    ContextCompat.getMainExecutor(context)
                ) { location ->
                    if (settled.compareAndSet(false, true)) {
                        mainHandler.removeCallbacks(timeoutRunnable)
                        if (location != null) {
                            resolveLocation(call, location)
                        } else if (bestCached != null) {
                            resolveLocation(call, bestCached)
                        } else {
                            call.reject("Unable to obtain current location")
                        }
                    }
                }
            } catch (_: Exception) {
                if (settled.compareAndSet(false, true)) {
                    mainHandler.removeCallbacks(timeoutRunnable)
                    if (bestCached != null) {
                        resolveLocation(call, bestCached)
                    } else {
                        call.reject("Unable to obtain current location")
                    }
                }
            }
        } else {
            val listener = object : LocationListener {
                override fun onLocationChanged(location: Location) {
                    if (settled.compareAndSet(false, true)) {
                        mainHandler.removeCallbacks(timeoutRunnable)
                        try {
                            locationManager.removeUpdates(this)
                        } catch (_: Exception) {
                        }
                        resolveLocation(call, location)
                    }
                }

                override fun onProviderEnabled(provider: String) {}
                override fun onProviderDisabled(provider: String) {}
            }
            legacyListener = listener
            mainHandler.post {
                try {
                    @Suppress("DEPRECATION")
                    locationManager.requestSingleUpdate(providers.first(), listener, Looper.getMainLooper())
                } catch (_: Exception) {
                    if (settled.compareAndSet(false, true)) {
                        mainHandler.removeCallbacks(timeoutRunnable)
                        if (bestCached != null) {
                            resolveLocation(call, bestCached)
                        } else {
                            call.reject("Unable to obtain current location")
                        }
                    }
                }
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun getBestLastKnownLocation(locationManager: LocationManager): Location? {
        val providers = try {
            locationManager.getProviders(true)
        } catch (_: Exception) {
            emptyList()
        }
        var best: Location? = null
        for (provider in providers) {
            val loc = try {
                locationManager.getLastKnownLocation(provider)
            } catch (_: Exception) {
                null
            } ?: continue

            if (best == null || loc.time > best.time || (loc.time == best.time && loc.accuracy < best.accuracy)) {
                best = loc
            }
        }
        return best
    }

    private fun resolveLocation(call: PluginCall, location: Location) {
        call.resolve(
            JSObject().apply {
                put("latitude", location.latitude)
                put("longitude", location.longitude)
                put("accuracy", location.accuracy.toDouble())
            }
        )
    }
}
