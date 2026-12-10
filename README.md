# Blob for Android (Expo)

Native Android app recreated in React Native + Expo, based on the iOS Blob interface.

## Run

```sh
npm install
npx expo start
```

Press `a` in the Expo terminal or run `npm run android` with an Android emulator/device connected.

## Android release

Configure an EAS project and build an Android App Bundle:

```sh
npx eas build:configure
npx eas build --platform android --profile production
```

The app currently keeps the profile and scan history on-device. The iOS app's CloudKit sync, passkeys and Core ML model are Apple-specific; this build provides a local camera capture flow and a clearly separate lightweight demo score until a cross-platform backend and mobile ML model are connected.
