import {
  GENERATED_MOBILE_CONFIG,
  type GeneratedMobileConfig,
} from './generatedMobileConfig';

export type PublicRuntimeConfig = GeneratedMobileConfig;

const PRIVATE_KEY_MARKERS = [
  'BEGIN PRIVATE KEY',
  'BEGIN EC PRIVATE KEY',
  'BEGIN RSA PRIVATE KEY',
  '-----BEGIN',
];

function sanitizePublicToken(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (PRIVATE_KEY_MARKERS.some((marker) => upper.includes(marker))) {
    return '';
  }
  return trimmed;
}

function sanitizePublicApiUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://localhost') ||
    trimmed.startsWith('http://127.0.0.1') ||
    trimmed.startsWith('/')
  ) {
    return trimmed.replace(/\/+$/, '');
  }
  return '';
}

function sanitizeCloudKitEnv(raw: unknown): 'development' | 'production' {
  return raw === 'development' ? 'development' : 'production';
}

export function getRuntimeConfig(): PublicRuntimeConfig {
  const bridgeConfig =
    typeof window !== 'undefined' && window.__BLOB_RUNTIME_CONFIG__
      ? window.__BLOB_RUNTIME_CONFIG__
      : undefined;

  const buildConfig =
    typeof __BLOB_BUILD_CONFIG__ !== 'undefined' ? __BLOB_BUILD_CONFIG__ : undefined;

  const viteEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env
      : ({} as Partial<ImportMetaEnv>);

  const mapKitToken =
    sanitizePublicToken(bridgeConfig?.mapKitToken) ||
    sanitizePublicToken(viteEnv.VITE_MAPKIT_TOKEN) ||
    sanitizePublicToken(buildConfig?.mapKitToken) ||
    sanitizePublicToken(GENERATED_MOBILE_CONFIG.mapKitToken);

  const cloudKitContainerId =
    sanitizePublicToken(bridgeConfig?.cloudKitContainerId) ||
    sanitizePublicToken(viteEnv.VITE_CLOUDKIT_CONTAINER_ID) ||
    sanitizePublicToken(buildConfig?.cloudKitContainerId) ||
    sanitizePublicToken(GENERATED_MOBILE_CONFIG.cloudKitContainerId);

  const cloudKitApiToken =
    sanitizePublicToken(bridgeConfig?.cloudKitApiToken) ||
    sanitizePublicToken(viteEnv.VITE_CLOUDKIT_API_TOKEN) ||
    sanitizePublicToken(buildConfig?.cloudKitApiToken) ||
    sanitizePublicToken(GENERATED_MOBILE_CONFIG.cloudKitApiToken);

  const cloudKitEnv = sanitizeCloudKitEnv(
    bridgeConfig?.cloudKitEnv ??
      viteEnv.VITE_CLOUDKIT_ENV ??
      buildConfig?.cloudKitEnv ??
      GENERATED_MOBILE_CONFIG.cloudKitEnv
  );

  const apiBaseUrl =
    sanitizePublicApiUrl(bridgeConfig?.apiBaseUrl) ||
    sanitizePublicApiUrl(viteEnv.VITE_API_BASE_URL) ||
    sanitizePublicApiUrl(buildConfig?.apiBaseUrl) ||
    sanitizePublicApiUrl(GENERATED_MOBILE_CONFIG.apiBaseUrl);

  return {
    mapKitToken,
    cloudKitContainerId,
    cloudKitApiToken,
    cloudKitEnv,
    apiBaseUrl,
  };
}
