import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export type NativeCameraOptions = {
  uploadLabel?: string;
  captureLabel?: string;
  closeLabel?: string;
  permissionDeniedText?: string;
  openSettingsLabel?: string;
  /** Throttle interval for live detection frames (100–250ms, i.e. 4–10 Hz). */
  detectionIntervalMs?: number;
};

export type NativeCameraResult =
  | { cancelled: true }
  | {
      cancelled: false;
      image: string;
      width: number;
      height: number;
      source: 'camera' | 'gallery';
      confidence: number;
      isLocked: boolean;
    };

export type DetectionFrameEvent = {
  image: string;
  width: number;
  height: number;
};

interface NativeCameraPluginInterface {
  open(options?: NativeCameraOptions): Promise<NativeCameraResult>;
  updateDetectionState(options: { confidence: number; isLocked: boolean }): Promise<void>;
  dismiss(): Promise<void>;
  addListener(
    eventName: 'frameForDetection',
    listenerFunc: (event: DetectionFrameEvent) => void
  ): Promise<PluginListenerHandle>;
}

const NativeCamera = registerPlugin<NativeCameraPluginInterface>('NativeCamera');

export function isNativeCameraAvailable(): boolean {
  return Capacitor.isNativePlatform();
}

export async function openNativeCamera(
  options: NativeCameraOptions,
  onFrameForDetection?: (frame: DetectionFrameEvent) => void
): Promise<NativeCameraResult> {
  let listenerHandle: PluginListenerHandle | null = null;
  if (onFrameForDetection) {
    listenerHandle = await NativeCamera.addListener('frameForDetection', onFrameForDetection);
  }
  try {
    return await NativeCamera.open(options);
  } finally {
    if (listenerHandle) {
      await listenerHandle.remove().catch(() => {});
    }
  }
}

export async function updateNativeDetectionState(confidence: number, isLocked: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeCamera.updateDetectionState({
      confidence: Math.max(0, Math.min(1, confidence)),
      isLocked,
    });
  } catch {
    // Ignore transient errors if modal already closed
  }
}

export async function dismissNativeCamera(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeCamera.dismiss();
  } catch {
    // Ignore if already dismissed
  }
}
