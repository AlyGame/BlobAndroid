import type { Language } from './types';

export const GREEN = '#28CD41';
export const GREEN_BRAND = '#00994D';
export const IOS_BLUE = '#007AFF';
export const IOS_RED = '#FF3B30';

export const copy: Record<
  Language,
  {
    welcome: string;
    subtitle: string;
    profileSetup: string;
    language: string;
    languageName: string;
    firstName: string;
    username: string;
    passwordHint: string;
    confirmPassword: string;
    continue: string;
    cloudkitFootnote: string;
    passwordMismatch: string;
    passwordShort: string;
    nameShort: string;
    usernameShort: string;
    scan: string;
    map: string;
    profileTab: string;
    hello: string;
    eco: string;
    outOf: string;
    qualityExcellent: string;
    qualityGood: string;
    qualityModerate: string;
    qualityPoor: string;
    firstScanHint: string;
    nearbyHint: string;
    scanArea: string;
    activity: string;
    zones: string;
    trend: string;
    recent: string;
    noScans: string;
    points: string;
    capture: string;
    close: string;
    result: string;
    pollution: string;
    earned: string;
    save: string;
    saved: string;
    savedCloudKit: string;
    addPhoto: string;
    changePhoto: string;
    ecoScoreLabel: string;
    appearance: string;
    notifications: string;
    privacyTab: string;
    help: string;
    signOut: string;
    delete: string;
    signOutConfirm: string;
    deleteConfirm: string;
    appearanceOptions: string;
    automatic: string;
    light: string;
    dark: string;
    cancel: string;
    yours: string;
    community: string;
    noCamera: string;
    uploadPhoto: string;
    scanning: string;
    cloudkitTitle: string;
    cloudkitSubtitle: string;
    cloudkitConnected: string;
    cloudkitLocalOnly: string;
    cloudkitConfigure: string;
    cloudkitSyncNow: string;
    weeklySummary: string;
    nearbyAlerts: string;
    scanReminders: string;
    helpDesc: string;
    privacyDesc: string;
    pointsTitle: string;
    pointsDesc: string;
    monthlyEvolution: string;
    scannedZonesTitle: string;
    deleteReport: string;
    viewOnMap: string;
    demoSetup: string;
    passwordOptional: string;
    includeDemoData: string;
    enterDemo: string;
    continueDemo: string;
    demoFootnote: string;
    demoQuickHint: string;
  }
> = {
  ro: {
    welcome: 'Bine ai venit pe Blob',
    subtitle:
      'Scanează deșeurile, monitorizează eco score-ul și contribuie activ la o comunitate mai curată.',
    profileSetup: 'CONFIGURARE PROFIL',
    language: 'Limbă',
    languageName: 'Română',
    firstName: 'Prenume',
    username: 'Nume de utilizator',
    passwordHint: 'Parolă (min. 6 caractere)',
    confirmPassword: 'Confirmă parola',
    continue: 'Continuă',
    cloudkitFootnote:
      'Profilul și rapoartele tale sunt sincronizate în siguranță în cloud-ul securizat Apple CloudKit.',
    passwordMismatch: 'Parolele nu coincid.',
    passwordShort: 'Parola trebuie să aibă cel puțin 6 caractere.',
    nameShort: 'Introdu prenumele (cel puțin 2 caractere).',
    usernameShort: 'Numele de utilizator trebuie să aibă cel puțin 3 caractere.',
    scan: 'Scanare',
    map: 'Hartă',
    profileTab: 'Profil',
    hello: 'Salut,',
    eco: 'ECO SCORE',
    outOf: 'din 10',
    qualityExcellent: 'Calitate excelentă',
    qualityGood: 'Calitate bună',
    qualityModerate: 'Poluare moderată',
    qualityPoor: 'Necesită curățenie',
    firstScanHint: 'Fă prima scanare pentru a calcula eco score-ul zonei tale.',
    nearbyHint: 'Scor calculat pe baza scanărilor tale din zonă.',
    scanArea: 'Scanează o zonă nouă',
    activity: 'Activitate',
    zones: 'Zone scanate',
    trend: 'Evoluție lunară',
    recent: 'Scanări recente',
    noScans: 'Încă nu ai zone scanate. Fă prima scanare pentru a începe.',
    points: 'puncte',
    capture: 'Fotografiază zona',
    close: 'Închide',
    result: 'Rezultatul scanării',
    pollution: 'Nivel de poluare',
    earned: 'Puncte câștigate',
    save: 'Salvează raportul',
    saved: 'Raport salvat și sincronizat local.',
    savedCloudKit: 'Raport salvat și sincronizat în Apple CloudKit.',
    addPhoto: 'Adaugă fotografie',
    changePhoto: 'Schimbă fotografia',
    ecoScoreLabel: 'Eco score',
    appearance: 'Aspect',
    notifications: 'Notificări',
    privacyTab: 'Confidențialitate',
    help: 'Ajutor',
    signOut: 'Deconectare',
    delete: 'Șterge contul',
    signOutConfirm: 'Sigur dorești să te deconectezi de pe acest dispozitiv?',
    deleteConfirm: 'Ștergi profilul și toate scanările salvate?',
    appearanceOptions: 'Alege aspectul',
    automatic: 'Automat (Sistem)',
    light: 'Luminos',
    dark: 'Întunecat',
    cancel: 'Anulează',
    yours: 'Ale tale',
    community: 'Comunitate',
    noCamera: 'Permite accesul la cameră sau încarcă o fotografie pentru scanare.',
    uploadPhoto: 'Încarcă fotografie',
    scanning: 'Se analizează zona...',
    cloudkitTitle: 'Sincronizare Apple CloudKit',
    cloudkitSubtitle:
      'Conectează un container Apple CloudKit JS pentru sincronizare nativă între iOS, Android și Web.',
    cloudkitConnected: 'Conectat la CloudKit',
    cloudkitLocalOnly: 'Mod local activ (Offline-First)',
    cloudkitConfigure: 'Configurare CloudKit DB',
    cloudkitSyncNow: 'Sincronizează acum',
    weeklySummary: 'Rezumat săptămânal Eco Score',
    nearbyAlerts: 'Alerte zone poluate din apropiere',
    scanReminders: 'Memento scanare săptămânală',
    helpDesc:
      'Scanează zonele din jurul tău pentru a calcula Eco Score-ul, a câștiga puncte și a ajuta comunitatea să mențină orașul curat.',
    privacyDesc:
      'Datele tale sunt criptate local și pot fi sincronizate securizat prin Apple CloudKit JS pe orice dispozitiv Apple sau Android.',
    pointsTitle: 'Punctele tale Blob',
    pointsDesc: 'Primești +10 puncte pentru fiecare zonă scanată și raportată.',
    monthlyEvolution: 'Evoluție lunară',
    scannedZonesTitle: 'Zone scanate',
    deleteReport: 'Șterge raportul',
    viewOnMap: 'Vezi pe hartă',
    demoSetup: 'Autentificare Demo',
    passwordOptional: 'Parolă (opțională în demo)',
    includeDemoData: 'Populează cu date demo',
    enterDemo: 'Intră în modul Demo',
    continueDemo: 'Continuă în Demo',
    demoFootnote:
      'Mod demo local · Fără bază de date conectată încă. Poți explora toată interfața instant.',
    demoQuickHint:
      'Lasă câmpurile libere pentru acces instant ca @alex_eco sau personalizează contul.',
  },
  en: {
    welcome: 'Welcome to Blob',
    subtitle:
      'Scan waste, monitor your eco score, and actively contribute to a cleaner community.',
    profileSetup: 'PROFILE SETUP',
    language: 'Language',
    languageName: 'English',
    firstName: 'First Name',
    username: 'Username',
    passwordHint: 'Password (min. 6 characters)',
    confirmPassword: 'Confirm password',
    continue: 'Continue',
    cloudkitFootnote:
      'Your profile and reports are securely synchronized in Apple CloudKit secure cloud.',
    passwordMismatch: 'Passwords do not match.',
    passwordShort: 'Password must be at least 6 characters.',
    nameShort: 'Enter your first name (at least 2 characters).',
    usernameShort: 'Username must be at least 3 characters.',
    scan: 'Scan',
    map: 'Map',
    profileTab: 'Profile',
    hello: 'Hello,',
    eco: 'ECO SCORE',
    outOf: 'out of 10',
    qualityExcellent: 'Excellent quality',
    qualityGood: 'Good quality',
    qualityModerate: 'Moderate pollution',
    qualityPoor: 'Needs cleanup',
    firstScanHint: 'Make your first scan to calculate your area’s eco score.',
    nearbyHint: 'Score calculated from your nearby area scans.',
    scanArea: 'Scan a new area',
    activity: 'Activity',
    zones: 'Scanned zones',
    trend: 'Monthly trend',
    recent: 'Recent scans',
    noScans: 'No scanned zones yet. Make your first scan to get started.',
    points: 'points',
    capture: 'Photograph area',
    close: 'Close',
    result: 'Scan result',
    pollution: 'Pollution level',
    earned: 'Points earned',
    save: 'Save report',
    saved: 'Report saved locally.',
    savedCloudKit: 'Report saved and synchronized to Apple CloudKit.',
    addPhoto: 'Add photo',
    changePhoto: 'Change photo',
    ecoScoreLabel: 'Eco score',
    appearance: 'Appearance',
    notifications: 'Notifications',
    privacyTab: 'Privacy',
    help: 'Help',
    signOut: 'Sign out',
    delete: 'Delete account',
    signOutConfirm: 'Are you sure you want to sign out on this device?',
    deleteConfirm: 'Delete your profile and all saved scans?',
    appearanceOptions: 'Choose appearance',
    automatic: 'Automatic (System)',
    light: 'Light',
    dark: 'Dark',
    cancel: 'Cancel',
    yours: 'Yours',
    community: 'Community',
    noCamera: 'Allow camera access or upload a photo to scan.',
    uploadPhoto: 'Upload photo',
    scanning: 'Analyzing area...',
    cloudkitTitle: 'Apple CloudKit Sync',
    cloudkitSubtitle:
      'Connect an Apple CloudKit JS container for native cross-platform sync across iOS, Android, and Web.',
    cloudkitConnected: 'Connected to CloudKit',
    cloudkitLocalOnly: 'Local mode active (Offline-First)',
    cloudkitConfigure: 'Configure CloudKit DB',
    cloudkitSyncNow: 'Sync now',
    weeklySummary: 'Weekly Eco Score digest',
    nearbyAlerts: 'Nearby pollution alerts',
    scanReminders: 'Weekly scan reminders',
    helpDesc:
      'Scan areas around you to calculate the local Eco Score, earn points, and help keep your community clean.',
    privacyDesc:
      'Your data is stored safely on your device and can be securely synchronized via Apple CloudKit JS on both Apple and Android.',
    pointsTitle: 'Your Blob Points',
    pointsDesc: 'You earn +10 points for every scanned and reported area.',
    monthlyEvolution: 'Monthly trend',
    scannedZonesTitle: 'Scanned zones',
    deleteReport: 'Delete report',
    viewOnMap: 'View on map',
    demoSetup: 'Demo Sign In',
    passwordOptional: 'Password (optional in demo)',
    includeDemoData: 'Include demo data',
    enterDemo: 'Enter Demo Mode',
    continueDemo: 'Continue to Demo',
    demoFootnote:
      'Local demo mode · No database connected yet. Explore the full interface right away.',
    demoQuickHint:
      'Leave fields blank for instant access as @alex_eco or customize your account.',
  },
};
