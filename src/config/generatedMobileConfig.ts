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
  "cloudKitContainerId": "",
  "cloudKitApiToken": "",
  "cloudKitEnv": "development",
  "apiBaseUrl": ""
} as const;
