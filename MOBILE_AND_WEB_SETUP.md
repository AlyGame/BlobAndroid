# Configurare pentru web, Android și iOS

## Situația modelelor

Modelele din `public/models` provin din același export YOLO11s, antrenat cu o singură clasă: `litter`, la intrare 960×960. TFLite și Core ML nu sunt executabile direct din pagina web Capacitor fără runtime-uri native compatibile. Exportul Core ML are atât fișierul `.mlmodel`, cât și `weight.bin`; copiați-le împreună dacă adăugați modelul la proiectul Xcode.

Fluxul de scanare din aplicația web trimite imaginea la `POST {VITE_API_BASE_URL}/api/detect`, format JSON `{ "image": "data:image/jpeg;base64,..." }`. Răspunsul așteptat: `{ "score": 1..10, "detections": [{"label":"litter","confidence":0..1,"box":[x,y,width,height]}] }`. În prezent endpoint-ul/backend-ul nu este inclus în proiect; fără el scanarea raportează eroare și folosește valoarea minimă sigură în formular.

## Chei și valori

Creați `BlobAndroid/.env.local` (nu îl comiteți) din `.env.example`:

- `VITE_API_BASE_URL`: URL HTTPS al serviciului de detecție și backend-ului aplicației. Serviciul trebuie să accepte originea web și să implementeze `/api/detect`.
- `VITE_CLOUDKIT_CONTAINER_ID`: identificatorul containerului CloudKit.
- `VITE_CLOUDKIT_API_TOKEN`: token CloudKit pentru acces public, generat în Apple Developer CloudKit Console.
- `VITE_CLOUDKIT_ENV`: `development` la test și `production` la lansare.
- `VITE_MAPKIT_TOKEN`: token JWT MapKit JS public, semnat de backend/CI din cheia privată Apple.

Aceste variabile `VITE_` intră în aplicația distribuită și pot fi extrase. Folosiți aici doar identificatori și tokenuri publice cu permisiuni limitate; nu puneți chei `.p8`, chei private, secrete Google/Firebase ori parole de administrator. Cheile private MapKit trebuie păstrate în backend/CI și folosite pentru a emite tokenuri cu termen scurt.

## Web

Puneți valorile în `.env.local` pentru dezvoltare. În hosting (Vercel/Netlify/etc.) configurați aceleași variabile ca environment variables pentru build și redeploy. CloudKit web trebuie să permită domeniul public al site-ului în configurația serviciului Apple. Endpoint-ul API trebuie să permită CORS pentru domeniul respectiv.

## Android

`BlobAndroid/.env.production` sau variabilele CI sunt citite la `npm run build:android`; comanda compilează configurația în bundle și sincronizează Capacitor. Pentru notificări push, puneți `google-services.json` în `BlobAndroid/android/app/`; acesta este separat de valorile `.env`. Nu includeți chei de service account în aplicație.

## iOS

`BlobAndroid/.env.production` sau variabilele CI sunt citite la `npm run build:ios`. CloudKit nativ cere și entitlements în Xcode: iCloud capability, containerul potrivit și provisioning profile cu acel container. MapKit nativ nu folosește MapKit JS token. Push cere capability Push Notifications și provisioning/APNs configurat; cheile APNs rămân în backend/Apple Developer, iar Firebase (dacă se folosește) cere `GoogleService-Info.plist` în targetul iOS.

## De completat pentru recunoaștere nativă

Pentru rulare locală pe Android trebuie adăugat un plugin Capacitor/Android cu TensorFlow Lite, care încarcă `public/models/android/best_float32.tflite`; pentru iOS trebuie un plugin Capacitor/Swift cu Core ML care încarcă ambele resurse din `public/models/ios`. Decode-ul YOLO (cutii și NMS) trebuie implementat pentru ieșirea exactă a exporturilor. Web-ul poate folosi același serviciu API, dar backend-ul modelului trebuie instalat separat. Nu am activat inferență falsă/aleatorie.
