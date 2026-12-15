import { registerPlugin } from '@capacitor/core';

export type ImpactStyle = 'light' | 'medium' | 'heavy' | 'rigid';
export type NotificationType = 'success' | 'warning' | 'error';

interface EcoHapticsPluginInterface {
  tap(options: { style: ImpactStyle }): Promise<void>;
  notification(options: { type: NotificationType }): Promise<void>;
  captureLong(): Promise<void>;
  startRamping(options: { duration: number }): Promise<void>;
  stopRamping(): Promise<void>;
  stopRampingWithFinish(): Promise<void>;
  playPaymentSuccessFeedback(): Promise<void>;
}

const NativeEcoHaptics = registerPlugin<EcoHapticsPluginInterface>('EcoHaptics');

function isNativeBridgeAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

function vibrateWeb(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore vibration blocked before user gesture
  }
}

let webRampTimer: number | null = null;

function clearWebRampTimer(): void {
  if (webRampTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(webRampTimer);
    webRampTimer = null;
  }
}

function buildWebRampingPattern(durationSeconds: number): number[] {
  const totalMs = Math.max(400, Math.round(durationSeconds * 1000));
  const tickTimesMs = [
    120, 400, 700, 980, 1240, 1480, 1700, 1900,
    2080, 2240, 2380, 2500, 2610, 2710, 2800, 2880, 2950,
  ];
  const pattern: number[] = [28];
  let cursor = 28;
  let step = 0;
  for (const t of tickTimesMs) {
    if (t >= totalMs) break;
    const gap = Math.max(18, t - cursor);
    const pulse = Math.min(52, 22 + step * 2);
    pattern.push(gap, pulse);
    cursor = t + pulse;
    step += 1;
  }
  return pattern;
}

export const EcoHaptics = {
  tap(style: ImpactStyle = 'light'): void {
    if (isNativeBridgeAvailable()) {
      void NativeEcoHaptics.tap({ style }).catch(() => {});
      return;
    }
    const ms = style === 'heavy' ? 28 : style === 'rigid' ? 22 : style === 'medium' ? 18 : 10;
    vibrateWeb(ms);
  },

  notification(type: NotificationType): void {
    if (isNativeBridgeAvailable()) {
      void NativeEcoHaptics.notification({ type }).catch(() => {});
      return;
    }
    if (type === 'warning') {
      vibrateWeb([38, 75, 42]);
    } else if (type === 'error') {
      vibrateWeb([40, 50, 40, 50, 60]);
    } else {
      vibrateWeb([24, 65, 36]);
    }
  },

  success(): void {
    this.notification('success');
  },

  warning(): void {
    this.notification('warning');
  },

  error(): void {
    this.notification('error');
  },

  captureLong(): void {
    if (isNativeBridgeAvailable()) {
      void NativeEcoHaptics.captureLong().catch(() => {});
      return;
    }
    vibrateWeb(38);
  },

  startRamping(durationSeconds = 3.0): void {
    if (isNativeBridgeAvailable()) {
      void NativeEcoHaptics.startRamping({ duration: durationSeconds }).catch(() => {});
      return;
    }
    clearWebRampTimer();
    vibrateWeb(buildWebRampingPattern(durationSeconds));
    if (typeof window !== 'undefined') {
      webRampTimer = window.setTimeout(() => {
        webRampTimer = null;
      }, Math.round(durationSeconds * 1000) + 50);
    }
  },

  stopRamping(): void {
    if (isNativeBridgeAvailable()) {
      void NativeEcoHaptics.stopRamping().catch(() => {});
      return;
    }
    clearWebRampTimer();
    vibrateWeb(0);
  },

  stopRampingWithFinish(): void {
    if (isNativeBridgeAvailable()) {
      void NativeEcoHaptics.stopRampingWithFinish().catch(() => {});
      return;
    }
    clearWebRampTimer();
    vibrateWeb([0, 24, 55, 38, 75, 30]);
  },

  playPaymentSuccessFeedback(): void {
    if (isNativeBridgeAvailable()) {
      void NativeEcoHaptics.playPaymentSuccessFeedback().catch(() => {});
      return;
    }
    clearWebRampTimer();
    vibrateWeb([30, 35, 175, 45, 38, 90, 42]);
  },
};
