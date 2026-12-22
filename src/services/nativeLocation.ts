import { Capacitor, registerPlugin } from '@capacitor/core';

export type GeoPositionResult = {
  latitude: number;
  longitude: number;
  accuracy?: number;
};

interface NativeLocationPluginInterface {
  getCurrentPosition(options?: { timeoutMs?: number }): Promise<GeoPositionResult>;
}

const NativeLocation = registerPlugin<NativeLocationPluginInterface>('NativeLocation');

/**
 * Fetches the user's current position using the OS-native location plugin on
 * Android & iOS so system permission dialogs always display "Blob" instead of
 * the WebView origin ("localhost"). Falls back to navigator.geolocation on web.
 */
export async function getDevicePosition(timeoutMs = 5000): Promise<GeoPositionResult> {
  if (Capacitor.isNativePlatform()) {
    return NativeLocation.getCurrentPosition({ timeoutMs });
  }

  return new Promise<GeoPositionResult>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation unavailable'));
      return;
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Geolocation timed out'));
      }
    }, timeoutMs + 300);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(err);
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 120000 }
    );
  });
}
