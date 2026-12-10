# Blob (Web)

Waste scanning, eco score monitoring, and community map application, migrated from the original React Native + Expo (`AlyGame/BlobAndroid`) codebase to Vite + React + TypeScript.

## Run

```sh
npm install
npm run dev
```

The development server runs on port `3000` (`0.0.0.0`).

## Features

- Bilingual onboarding & profile setup (`ro` / `en`) persisted in `localStorage`
- Eco Score & Activity dashboard with recent scans
- Camera capture modal (`getUserMedia` + photo upload / demo fallback) and scan result bottom sheet
- Interactive Leaflet community map with category filters (`All`, `Yours`, `Community`) and geolocation centering
- Profile settings with Automatic / Light / Dark appearance, notifications toggle, language switcher, sign out, and account reset
