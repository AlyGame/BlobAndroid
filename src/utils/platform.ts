export type AppPlatform = 'ios' | 'android' | 'web';

export function getAppPlatform(): AppPlatform {
  if (typeof window !== 'undefined') {
    const capPlatform = window.Capacitor?.getPlatform?.();
    if (capPlatform === 'ios') return 'ios';
    if (capPlatform === 'android') return 'android';
  }

  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent || '';
  const isStandardIOS = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (isStandardIOS || isIPadOS) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'web';
}

export function isIOSDevice(): boolean {
  return getAppPlatform() === 'ios';
}

export function isAndroidDevice(): boolean {
  return getAppPlatform() === 'android';
}

export function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

export function getAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  const base =
    typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${clean}`;
}
