/// <reference types="vite/client" />

import type { PublicRuntimeConfig } from './config/runtimeConfig';

declare global {
  interface ImportMetaEnv {
    readonly VITE_MAPKIT_TOKEN?: string;
    readonly VITE_CLOUDKIT_CONTAINER_ID?: string;
    readonly VITE_CLOUDKIT_API_TOKEN?: string;
    readonly VITE_CLOUDKIT_ENV?: 'development' | 'production' | string;
    readonly VITE_API_BASE_URL?: string;
    readonly VITE_BASE_PATH?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }

  const __BLOB_BUILD_CONFIG__: Partial<PublicRuntimeConfig> | undefined;

  interface Window {
    __BLOB_RUNTIME_CONFIG__?: Partial<PublicRuntimeConfig>;
    Capacitor?: {
      getPlatform?: () => string;
      isNativePlatform?: () => boolean;
    };
  }
}

export {};
