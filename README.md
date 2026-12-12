# Blob (Web, iOS & Android)

Waste scanning, eco score monitoring, and community map application built with Vite + React + TypeScript and wrapped for native iOS & Android via Capacitor.

## Run (Web)

```sh
npm install
npm run dev
```

The development server runs on port `3000` (`0.0.0.0`).

## Environment Variables & Secret Separation

Blob is designed to compile cleanly **without** any `.env` file on the phone or an iOS Shortcut injecting keys at runtime.

- **Public Client Tokens (`VITE_*`)** — Set on your desktop/CI build machine (shell env vars or a gitignored `.env.local` / `.env.production`). At compile time, `scripts/generate-mobile-config.mjs` and `vite.config.ts` bake ONLY allowlisted public keys into `dist/` and `src/config/generatedMobileConfig.ts`:
  - `VITE_MAPKIT_TOKEN`: Public Apple MapKit JS token (origin-restricted to `capacitor://localhost`, `https://localhost`, and your web domain). **Optional** — when omitted, `AppleMapView` falls back automatically to the MapLibre vector canvas (and offline static vector fallback).
  - `VITE_CLOUDKIT_CONTAINER_ID` / `VITE_CLOUDKIT_API_TOKEN` / `VITE_CLOUDKIT_ENV`: Optional public CloudKit JS settings.
  - `VITE_API_BASE_URL`: Optional public backend URL.
- **Server / CI-Only Secrets (NEVER `VITE_*`)** — Keep Apple `.p8` private signing keys, Team IDs, and Key IDs strictly in CI or backend services. Both `scripts/mobile-env.mjs` and `src/config/runtimeConfig.ts` strip PEM private key material if ever accidentally supplied.

## Compiling for iOS & Android (No Phone-Side `.env` Needed)

### 1. Build Web Assets & Bake Build-Time Config

With optional public tokens (from desktop shell or CI):
```sh
VITE_MAPKIT_TOKEN="your_public_mapkit_jwt" npm run build:mobile
```

Or with **no env vars / no `.env` file at all** (uses safe offline/vector map fallbacks):
```sh
npm run build:mobile
```

### 2. Sync & Compile iOS (macOS + Xcode)

```sh
npm run build:ios
npm run open:ios
```

In Xcode, select your team/signing certificate and build/run on Simulator or iPhone (`ios/App/App.xcodeproj`).

### 3. Sync & Compile Android (Android Studio / Gradle)

```sh
npm run build:android
npm run open:android
```

Or build an APK directly via Gradle from the `android/` directory:
```sh
cd android && ./gradlew assembleDebug
```
