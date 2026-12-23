// Auto-generated at compile time by scripts/generate-mobile-config.mjs.
// Contains ONLY public client-safe configuration (never private keys or server secrets).
// Safe empty defaults are used when compiling without a .env file.

export interface GeneratedMobileConfig {
  mapKitToken: string;
  cloudKitContainerId: string;
  cloudKitApiToken: string;
  cloudKitEnv: 'development' | 'production';
  apiBaseUrl: string;
}

export const GENERATED_MOBILE_CONFIG: GeneratedMobileConfig = {
  "mapKitToken": "",
  "cloudKitContainerId": "iCloud.com.sebastian.blob",
  "cloudKitApiToken": "26baa93aa05b190b3065e7636817d21459edb3328bd66c3ac870f8aa06a27fa6",
  "cloudKitEnv": "production",
  "apiBaseUrl": "https://blob-android.vercel.app"
} as const;
