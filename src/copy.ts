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
    language: string;
    languageName: string;
    firstName: string;
    passwordShort: string;
    nameShort: string;
    scan: string;
    map: string;
    rewardsTab: string;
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
    automatic: string;
    light: string;
    dark: string;
    cancel: string;
    all: string;
    yours: string;
    community: string;
    pts: string;
    thisMonth: string;
    nearbyScans: string;
    nearbyScan: string;
    liveScoreHint: string;
    noCamera: string;
    uploadPhoto: string;
    scanning: string;
    cloudkitSubtitle: string;
    cloudkitConnected: string;
    cloudkitLocalOnly: string;
    cloudkitConfigure: string;
    cloudkitSyncNow: string;
    weeklySummary: string;
    nearbyAlerts: string;
    scanReminders: string;
    helpDesc: string;
    helpStepScanTitle: string;
    helpStepScanBody: string;
    helpStepMapTitle: string;
    helpStepMapBody: string;
    helpStepRewardsTitle: string;
    helpStepRewardsBody: string;
    privacyDesc: string;
    privacyLocalTitle: string;
    privacyLocalBody: string;
    privacyCameraTitle: string;
    privacyCameraBody: string;
    privacyLocationTitle: string;
    privacyLocationBody: string;
    pointsTitle: string;
    pointsDesc: string;
    monthlyEvolution: string;
    scannedZonesTitle: string;
    deleteReport: string;
    viewOnMap: string;
    profileSetup: string;
    usernamePlaceholder: string;
    passwordPlaceholder: string;
    confirmPasswordPlaceholder: string;
    passwordMismatch: string;
    continueBtn: string;
    cloudkitOnboardingFootnote: string;
    // Onboarding & Login (BlobIOS parity)
    createAccountTab: string;
    loginAccountTab: string;
    referralCodePlaceholder: string;
    referralBonusTag: string;
    signedSecurityFooter: string;
    usernameInvalid: string;
    usernameTaken: string;
    usernameAvailable: string;
    checkingUsername: string;
    discoverTitle: string;
    discoverSubtitle: string;
    feature1Title: string;
    feature1Desc: string;
    feature2Title: string;
    feature2Desc: string;
    feature3Title: string;
    feature3Desc: string;
    skipBtn: string;
    backBtn: string;
    getStartedBtn: string;
    recoverAccountTitle: string;
    recoverAccountHint: string;
    recoverAccountBtn: string;
    accountNotFound: string;
    invalidAccountPassword: string;
    useRecoveryCodeToggle: string;
    usePasswordToggle: string;
    recoveryCodePlaceholder: string;
    recoveryCodeLabel: string;
    recoveryCodeHint: string;
    copyRecoveryCode: string;
    copiedLabel: string;
    exportBackupCode: string;
    importBackupToggle: string;
    importBackupPlaceholder: string;
    invalidBackupCode: string;
    pointsRestoredNote: string;
    welcomeBack: string;
    deviceVerified: string;
    unlockFaceId: string;
    enableFaceId: string;
    continueAs: string;
    useAnotherAccount: string;
    verifyPasswordLabel: string;
    // Legacy BlobIOS migration
    legacyIosTab: string;
    legacyIosPrompt: string;
    legacyIosSwitchBtn: string;
    legacyIosICloudHint: string;
    legacyIosICloudNoCloudKit: string;
    legacyIosVerifiedPrefix: string;
    legacyIosSetPasswordBtn: string;
    legacyIosNotFound: string;
    legacyIosNotOwner: string;
    legacyProtectTitle: string;
    legacyProtectDesc: string;
    legacyProtectAction: string;
    legacyProtectSaved: string;
    // Rewards & Business Upload
    rewardsTitle: string;
    ecoBalance: string;
    availableRewards: string;
    myVouchers: string;
    redeem: string;
    redeemReward: string;
    confirmRedeem: string;
    insufficientPoints: string;
    needMorePoints: string;
    redeeming: string;
    redeemSuccess: string;
    voucherCode: string;
    noRewardsAvailable: string;
    noVouchersYet: string;
    balanceBefore: string;
    balanceAfter: string;
    viewVouchers: string;
    done: string;
    earnedLabel: string;
    spentLabel: string;
    cleanedStatus: string;
    reportedStatus: string;
    archivedStatus: string;
    businessUploadTrigger: string;
    businessSheetTitle: string;
    businessSignedInAs: string;
    manageBusinessOffers: string;
    uploadOfferBtn: string;
    offerUploadedToast: string;
    openFullPortal: string;
    // Portal & Auth
    portalTrigger: string;
    portalTitle: string;
    portalSubtitle: string;
    backToApp: string;
    partnerRole: string;
    adminRole: string;
    signIn: string;
    signUp: string;
    businessName: string;
    email: string;
    password: string;
    city: string;
    category: string;
    createPartnerAccount: string;
    signInPartner: string;
    signInAdmin: string;
    demoPartnerFill: string;
    demoAdminFill: string;
    invalidCredentials: string;
    emailExists: string;
    accountSuspended: string;
    // Partner Dashboard
    partnerOverview: string;
    createReward: string;
    editReward: string;
    rewardTitle: string;
    rewardDescription: string;
    pointsCost: string;
    stockLimit: string;
    activeStatus: string;
    inactiveStatus: string;
    totalRewards: string;
    activeOffers: string;
    totalRedemptions: string;
    pointsRedeemed: string;
    redemptionHistory: string;
    noRedemptionsYet: string;
    saveReward: string;
    deleteReward: string;
    deleteRewardConfirm: string;
    rewardImageLabel: string;
    rewardImageUpload: string;
    rewardImageUrlPlaceholder: string;
    rewardImageRemove: string;
    rewardImageHint: string;
    rewardPreviewLabel: string;
    allOffersFilter: string;
    activeOffersFilter: string;
    pausedOffersFilter: string;
    // Admin Dashboard
    adminConsole: string;
    wasteZones: string;
    partnersTab: string;
    platformRewards: string;
    cloudkitSyncTab: string;
    allStatuses: string;
    markCleaned: string;
    reopenZone: string;
    archiveZone: string;
    inspectReport: string;
    deleteZoneConfirm: string;
    activatePartner: string;
    suspendPartner: string;
    deletePartnerConfirm: string;
  }
> = {
  ro: {
    welcome: 'Bine ai venit pe Blob',
    subtitle:
      'Scanează deșeurile, monitorizează scorul ecologic și contribuie activ la o comunitate mai curată.',
    language: 'Limbă',
    languageName: 'Română',
    firstName: 'Prenume',
    passwordShort: 'Parola trebuie să aibă cel puțin 6 caractere.',
    nameShort: 'Introdu prenumele (cel puțin 2 caractere).',
    scan: 'Scanare',
    map: 'Hartă',
    rewardsTab: 'Recompense',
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
    saved: 'Scanare salvată strict local pe dispozitiv.',
    savedCloudKit: 'Scanare salvată local pe dispozitiv (scorul tău a fost actualizat în CloudKit).',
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
    automatic: 'Automat (Sistem)',
    light: 'Luminos',
    dark: 'Întunecat',
    cancel: 'Anulează',
    all: 'Toate',
    yours: 'Ale tale',
    community: 'Comunitate',
    pts: 'pct',
    thisMonth: 'Luna aceasta',
    nearbyScans: 'scanări în zonă',
    nearbyScan: 'scanare în zonă',
    liveScoreHint: 'Scor live calculat din scanările publice din zona în care te afli acum.',
    noCamera: 'Permite accesul la cameră sau încarcă o fotografie pentru scanare.',
    uploadPhoto: 'Încarcă fotografie',
    scanning: 'Se analizează zona...',
    cloudkitSubtitle:
      'Conectează containerul Apple CloudKit JS (iCloud.com.sebastian.blob) pentru identități, scoruri și oferte business.',
    cloudkitConnected: 'Conectat la CloudKit',
    cloudkitLocalOnly: 'Mod local activ (Offline-First)',
    cloudkitConfigure: 'Configurare CloudKit DB',
    cloudkitSyncNow: 'Sincronizează acum',
    weeklySummary: 'Rezumat săptămânal Eco Score',
    nearbyAlerts: 'Alerte zone poluate din apropiere',
    scanReminders: 'Memento scanare săptămânală',
    helpDesc:
      'Scanează zonele din jurul tău pentru a calcula Eco Score-ul, a câștiga puncte și a ajuta comunitatea să mențină orașul curat.',
    helpStepScanTitle: '1. Scanează o zonă',
    helpStepScanBody: 'Folosește camera sau încarcă o fotografie din zona verificată.',
    helpStepMapTitle: '2. Urmărește harta și scorul',
    helpStepMapBody: 'Vezi zonele tale și ale comunității direct pe hartă.',
    helpStepRewardsTitle: '3. Câștigă și revendică puncte',
    helpStepRewardsBody: 'Primești +10 puncte la fiecare raport salvat pentru recompense eco.',
    privacyDesc:
      'Scanările și fotografiile tale rămân strict private pe dispozitiv și NU sunt încărcate în cloud. Doar identitatea contului, scorul și recompensele folosesc CloudKit.',
    privacyLocalTitle: 'Scanări strict pe dispozitiv',
    privacyLocalBody: 'Fotografiile și rapoartele de scanare rămân exclusiv local, fără upload în cloud.',
    privacyCameraTitle: 'Cameră și fotografii',
    privacyCameraBody: 'Accesate doar atunci când fotografiezi sau încarci o scanare.',
    privacyLocationTitle: 'Localizare',
    privacyLocationBody: 'Folosită doar pentru a poziționa raportul și a centra harta.',
    pointsTitle: 'Punctele tale Blob',
    pointsDesc: 'Primești +10 puncte pentru fiecare zonă scanată și raportată.',
    monthlyEvolution: 'Evoluție lunară',
    scannedZonesTitle: 'Zone scanate',
    deleteReport: 'Șterge raportul',
    viewOnMap: 'Vezi pe hartă',
    profileSetup: 'CONFIGURARE PROFIL',
    usernamePlaceholder: 'Nume de utilizator',
    passwordPlaceholder: 'Parolă (min. 6 caractere)',
    confirmPasswordPlaceholder: 'Confirmă parola',
    passwordMismatch: 'Parolele nu coincid.',
    continueBtn: 'Continuă',
    cloudkitOnboardingFootnote:
      'Identitatea profilului tău este semnată pe dispozitiv și sincronizată în siguranță în Apple CloudKit. Scanările rămân local.',
    createAccountTab: 'Cont nou',
    loginAccountTab: 'Am deja cont',
    referralCodePlaceholder: 'Cod recomandare / prieten (opțional)',
    referralBonusTag: '+5 pct',
    signedSecurityFooter: 'Securizat prin CloudKit & semnat pe acest dispozitiv.',
    usernameInvalid: 'Folosește 3-20 caractere (litere mici, cifre, _ sau .), fără spații.',
    usernameTaken: 'Acest username este deja asociat altui cont CloudKit.',
    usernameAvailable: 'Nume de utilizator disponibil',
    checkingUsername: 'Se verifică disponibilitatea…',
    discoverTitle: 'Descoperă Blob',
    discoverSubtitle: 'Explorează funcționalitățile create pentru a proteja natura și a câștiga puncte.',
    feature1Title: 'Scor Ecologic & Monitorizare',
    feature1Desc: 'Calculează scorul ecologic al zonei tale în timp real și urmărește progresul comunității.',
    feature2Title: 'Scanare & Detecție Deșeuri',
    feature2Desc: 'Fotografiază și identifică deșeurile din jur, salvându-le local pe harta interactivă.',
    feature3Title: 'Hartă & Recompense',
    feature3Desc: 'Primești +10 puncte per scanare și le poți revendica pe oferte de la business-uri eco.',
    skipBtn: 'Sari peste',
    backBtn: 'Înapoi',
    getStartedBtn: 'Să începem',
    recoverAccountTitle: 'Autentificare cont existent',
    recoverAccountHint: 'Introdu @username și parola contului tău pentru a-ți recupera profilul și punctele pe acest telefon.',
    recoverAccountBtn: 'Intră în cont',
    accountNotFound: 'Nu am găsit niciun cont înregistrat cu acest username.',
    invalidAccountPassword: 'Parolă sau cod de recuperare incorect.',
    useRecoveryCodeToggle: 'Am uitat parola · folosește codul de recuperare',
    usePasswordToggle: 'Înapoi la autentificarea cu parolă',
    recoveryCodePlaceholder: 'Cod de recuperare (ex: BLOB-XXXX-XXXX)',
    recoveryCodeLabel: 'Cod de recuperare cont',
    recoveryCodeHint: 'Salvează acest cod. Îl poți folosi împreună cu @username pentru a-ți muta contul și punctele pe un telefon nou.',
    copyRecoveryCode: 'Copiază codul',
    copiedLabel: 'Copiat',
    exportBackupCode: 'Copiază pachet transfer telefon nou',
    importBackupToggle: 'Am un pachet de transfer de pe vechiul telefon',
    importBackupPlaceholder: 'Lipește codul de transfer + introdu parola contului',
    invalidBackupCode: 'Cod de transfer invalid sau parolă incorectă.',
    pointsRestoredNote: 'Punctele și voucherele tale au fost restaurate în siguranță.',
    welcomeBack: 'Bun venit înapoi',
    deviceVerified: 'Dispozitiv și cont verificate',
    unlockFaceId: 'Deblochează cu Face ID / Passkey',
    enableFaceId: 'Activează Face ID / Passkey',
    continueAs: 'Deblochează contul',
    useAnotherAccount: 'Folosește alt cont / Creează cont nou',
    verifyPasswordLabel: 'Introdu parola contului',
    legacyIosTab: 'iOS / iCloud',
    legacyIosPrompt: 'Acest cont a fost creat în versiunea anterioară de iOS și nu are încă parolă. Conectează-te cu Apple iCloud pentru a-l prelua în siguranță.',
    legacyIosSwitchBtn: 'Continuă cu Apple iCloud',
    legacyIosICloudHint: 'Dacă aveai deja cont în varianta anterioară de iOS, autentifică-te cu același cont Apple iCloud pentru a-ți recupera automat @username-ul și punctele.',
    legacyIosICloudNoCloudKit: 'Sincronizarea Apple CloudKit JS nu este configurată încă pe acest portal. Dacă ești pe același iPhone, actualizează aplicația direct peste varianta veche pentru migrare automată.',
    legacyIosVerifiedPrefix: 'Cont iOS verificat',
    legacyIosSetPasswordBtn: 'Setează parola și intră în cont',
    legacyIosNotFound: 'Nu am găsit un cont BlobIOS asociat acestui cont Apple iCloud.',
    legacyIosNotOwner: 'Acest @username aparține altui cont Apple iCloud și nu poate fi preluat.',
    legacyProtectTitle: 'Protejează-ți contul din iOS',
    legacyProtectDesc: 'Contul și punctele tale au fost păstrate automat. Setează o parolă pentru a nu le pierde când schimbi telefonul.',
    legacyProtectAction: 'Setează parolă',
    legacyProtectSaved: 'Parola și codul de recuperare au fost activate pentru contul tău.',
    rewardsTitle: 'Recompense',
    ecoBalance: 'SOLD ECO',
    availableRewards: 'Disponibile',
    myVouchers: 'Voucherele mele',
    redeem: 'Revendică',
    redeemReward: 'Confirmă revendicarea',
    confirmRedeem: 'Revendică recompensa',
    insufficientPoints: 'Puncte insuficiente',
    needMorePoints: 'Mai ai nevoie de',
    redeeming: 'Se generează voucherul...',
    redeemSuccess: 'Recompensă revendicată!',
    voucherCode: 'Cod voucher',
    noRewardsAvailable: 'Nu există recompense active momentan.',
    noVouchersYet: 'Nu ai revendicat încă nicio recompensă. Scanează zone pentru a acumula puncte.',
    balanceBefore: 'Sold curent',
    balanceAfter: 'Sold după revendicare',
    viewVouchers: 'Vezi voucherele',
    done: 'Gata',
    earnedLabel: 'câștigate',
    spentLabel: 'cheltuite',
    cleanedStatus: 'Curățat',
    reportedStatus: 'Raportat',
    archivedStatus: 'Arhivat',
    businessUploadTrigger: 'Încarcă ofertă Business',
    businessSheetTitle: 'Oferte Business · CloudKit',
    businessSignedInAs: 'Conectat ca partener',
    manageBusinessOffers: 'Ofertele tale active',
    uploadOfferBtn: 'Publică oferta în CloudKit',
    offerUploadedToast: 'Oferta business a fost publicată!',
    openFullPortal: 'Deschide Portalul complet',
    portalTrigger: 'Portal Parteneri & Admin',
    portalTitle: 'Portal Blob Web',
    portalSubtitle: 'Administrare recompense pentru parteneri și monitorizare zone raportate.',
    backToApp: 'Înapoi la Blob',
    partnerRole: 'Partener Business',
    adminRole: 'Admin Blob',
    signIn: 'Autentificare',
    signUp: 'Cont nou',
    businessName: 'Nume brand / afacere',
    email: 'Email',
    password: 'Parolă',
    city: 'Oraș',
    category: 'Categorie',
    createPartnerAccount: 'Creează cont partener',
    signInPartner: 'Autentificare partener',
    signInAdmin: 'Autentificare Super Admin',
    demoPartnerFill: 'Completează partener demo',
    demoAdminFill: 'Completează admin demo',
    invalidCredentials: 'Email sau parolă incorectă.',
    emailExists: 'Există deja un cont partener cu acest email.',
    accountSuspended: 'Acest cont partener este suspendat. Contactează echipa Blob.',
    partnerOverview: 'Recompense & Statistici',
    createReward: 'Adaugă recompensă',
    editReward: 'Editează recompensa',
    rewardTitle: 'Titlu recompensă',
    rewardDescription: 'Descriere & condiții',
    pointsCost: 'Cost în puncte',
    stockLimit: 'Limită stoc (opțional)',
    activeStatus: 'Activă',
    inactiveStatus: 'Inactivă',
    totalRewards: 'Recompense create',
    activeOffers: 'Oferte active',
    totalRedemptions: 'Revendicări totale',
    pointsRedeemed: 'Puncte revendicate',
    redemptionHistory: 'Istoric revendicări',
    noRedemptionsYet: 'Nicio revendicare înregistrată încă.',
    saveReward: 'Salvează recompensa',
    deleteReward: 'Șterge recompensa',
    deleteRewardConfirm: 'Sigur dorești să ștergi această recompensă?',
    rewardImageLabel: 'Imagine recompensă',
    rewardImageUpload: 'Încarcă imagine',
    rewardImageUrlPlaceholder: 'Sau lipește link imagine (https://...)',
    rewardImageRemove: 'Elimină',
    rewardImageHint: 'Optimizată automat pentru aplicația mobilă (JPG/PNG/WebP).',
    rewardPreviewLabel: 'Previzualizare în aplicație',
    allOffersFilter: 'Toate',
    activeOffersFilter: 'Active',
    pausedOffersFilter: 'În pauză',
    adminConsole: 'Consolă Super Admin',
    wasteZones: 'Zone raportate',
    partnersTab: 'Parteneri',
    platformRewards: 'Recompense platformă',
    cloudkitSyncTab: 'CloudKit JS',
    allStatuses: 'Toate',
    markCleaned: 'Marchează curățat',
    reopenZone: 'Redeschide zona',
    archiveZone: 'Arhivează',
    inspectReport: 'Inspectare raport',
    deleteZoneConfirm: 'Ștergi definitiv acest raport de zonă?',
    activatePartner: 'Activează',
    suspendPartner: 'Suspendă',
    deletePartnerConfirm: 'Ștergi acest cont partener și recompensele asociate?',
  },
  en: {
    welcome: 'Welcome to Blob',
    subtitle:
      'Scan waste, monitor your eco score, and actively contribute to a cleaner community.',
    language: 'Language',
    languageName: 'English',
    firstName: 'First Name',
    passwordShort: 'Password must be at least 6 characters.',
    nameShort: 'Enter your first name (at least 2 characters).',
    scan: 'Scan',
    map: 'Map',
    rewardsTab: 'Rewards',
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
    saved: 'Scan saved locally on your device.',
    savedCloudKit: 'Scan saved locally on device (your points balance synced to CloudKit).',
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
    automatic: 'Automatic (System)',
    light: 'Light',
    dark: 'Dark',
    cancel: 'Cancel',
    all: 'All',
    yours: 'Yours',
    community: 'Community',
    pts: 'pts',
    thisMonth: 'This month',
    nearbyScans: 'nearby scans',
    nearbyScan: 'nearby scan',
    liveScoreHint: 'Live score calculated from public scans around where you stand right now.',
    noCamera: 'Allow camera access or upload a photo to scan.',
    uploadPhoto: 'Upload photo',
    scanning: 'Analyzing area...',
    cloudkitSubtitle:
      'Connect your Apple CloudKit JS container (iCloud.com.sebastian.blob) for identities, points, and business offers.',
    cloudkitConnected: 'Connected to CloudKit',
    cloudkitLocalOnly: 'Local mode active (Offline-First)',
    cloudkitConfigure: 'Configure CloudKit DB',
    cloudkitSyncNow: 'Sync now',
    weeklySummary: 'Weekly Eco Score digest',
    nearbyAlerts: 'Nearby pollution alerts',
    scanReminders: 'Weekly scan reminders',
    helpDesc:
      'Scan areas around you to calculate the local Eco Score, earn points, and help keep your community clean.',
    helpStepScanTitle: '1. Scan an area',
    helpStepScanBody: 'Use your camera or upload a photo of the area you want to report.',
    helpStepMapTitle: '2. Track Eco Score & Map',
    helpStepMapBody: 'Browse your scans and community reports on the interactive map.',
    helpStepRewardsTitle: '3. Earn & redeem points',
    helpStepRewardsBody: 'Earn +10 points for every saved scan and unlock partner rewards.',
    privacyDesc:
      'Your scans and photos stay strictly private on your device and are NOT uploaded to the cloud. Only your profile identity, points, and business offers use CloudKit.',
    privacyLocalTitle: 'Scans stay on-device',
    privacyLocalBody: 'Scan photos and waste reports stay strictly local without cloud uploads.',
    privacyCameraTitle: 'Camera & Photos',
    privacyCameraBody: 'Only accessed when you capture or upload a waste scan photo.',
    privacyLocationTitle: 'Location',
    privacyLocationBody: 'Only used to pin your saved scan and center the map on your area.',
    pointsTitle: 'Your Blob Points',
    pointsDesc: 'You earn +10 points for every scanned and reported area.',
    monthlyEvolution: 'Monthly trend',
    scannedZonesTitle: 'Scanned zones',
    deleteReport: 'Delete report',
    viewOnMap: 'View on map',
    profileSetup: 'PROFILE SETUP',
    usernamePlaceholder: 'Username',
    passwordPlaceholder: 'Password (min. 6 characters)',
    confirmPasswordPlaceholder: 'Confirm password',
    passwordMismatch: 'Passwords do not match.',
    continueBtn: 'Continue',
    cloudkitOnboardingFootnote:
      'Your profile identity is signed on-device and securely synchronized with Apple CloudKit. Scans stay local.',
    createAccountTab: 'New account',
    loginAccountTab: 'I have an account',
    referralCodePlaceholder: 'Referral / friend code (optional)',
    referralBonusTag: '+5 pts',
    signedSecurityFooter: 'Secured via CloudKit & signed on this device.',
    usernameInvalid: 'Use 3-20 characters (lowercase letters, digits, _ or .), no spaces.',
    usernameTaken: 'This username is already linked to another CloudKit account.',
    usernameAvailable: 'Username is available',
    checkingUsername: 'Checking availability…',
    discoverTitle: 'Discover Blob',
    discoverSubtitle: 'Explore the features designed to protect nature and earn points.',
    feature1Title: 'Eco Score & Monitoring',
    feature1Desc: 'Calculate your area’s eco score in real-time and track community progress.',
    feature2Title: 'Scan & Detect Waste',
    feature2Desc: 'Take a photo to identify waste and log it locally onto the interactive map.',
    feature3Title: 'Map & Rewards',
    feature3Desc: 'Earn up to 10 points per scan and redeem offers from eco business partners.',
    skipBtn: 'Skip',
    backBtn: 'Back',
    getStartedBtn: 'Get Started',
    recoverAccountTitle: 'Sign in to existing account',
    recoverAccountHint: 'Enter your @username and password to verify ownership and restore your profile and points on this phone.',
    recoverAccountBtn: 'Sign in',
    accountNotFound: 'No registered account found for this username.',
    invalidAccountPassword: 'Incorrect password or recovery code.',
    useRecoveryCodeToggle: 'Forgot password · use recovery code',
    usePasswordToggle: 'Back to password sign in',
    recoveryCodePlaceholder: 'Recovery code (e.g. BLOB-XXXX-XXXX)',
    recoveryCodeLabel: 'Account recovery code',
    recoveryCodeHint: 'Keep this code safe. Use it with your @username to recover your account and points on a new phone.',
    copyRecoveryCode: 'Copy code',
    copiedLabel: 'Copied',
    exportBackupCode: 'Copy new-phone transfer token',
    importBackupToggle: 'I have a transfer token from my old phone',
    importBackupPlaceholder: 'Paste transfer token + enter your password',
    invalidBackupCode: 'Invalid transfer token or wrong password.',
    pointsRestoredNote: 'Your points balance and vouchers have been safely restored.',
    welcomeBack: 'Welcome back',
    deviceVerified: 'Device & Account Verified',
    unlockFaceId: 'Unlock with Face ID / Passkey',
    enableFaceId: 'Enable Face ID / Passkey',
    continueAs: 'Unlock account',
    useAnotherAccount: 'Use another account / Create new',
    verifyPasswordLabel: 'Enter account password',
    legacyIosTab: 'iOS / iCloud',
    legacyIosPrompt: 'This account was created in the previous iOS app without a password. Sign in with Apple iCloud to verify ownership safely.',
    legacyIosSwitchBtn: 'Verify with Apple iCloud',
    legacyIosICloudHint: 'Existing iOS users: sign in with the Apple iCloud account linked to your previous Blob app to restore your @username and points automatically.',
    legacyIosICloudNoCloudKit: 'Apple CloudKit JS is not configured here yet. On the same iPhone, updating directly over the previous app migrates your account automatically.',
    legacyIosVerifiedPrefix: 'Verified iOS account',
    legacyIosSetPasswordBtn: 'Set password & open account',
    legacyIosNotFound: 'No existing BlobIOS account was found for this Apple iCloud account.',
    legacyIosNotOwner: 'This @username belongs to a different Apple iCloud account.',
    legacyProtectTitle: 'Secure your migrated iOS account',
    legacyProtectDesc: 'Your account and points were preserved automatically. Set a password so you can also move them to a new phone.',
    legacyProtectAction: 'Set password',
    legacyProtectSaved: 'Password and recovery code are now active for your account.',
    rewardsTitle: 'Rewards',
    ecoBalance: 'ECO BALANCE',
    availableRewards: 'Available',
    myVouchers: 'My Vouchers',
    redeem: 'Redeem',
    redeemReward: 'Confirm Redemption',
    confirmRedeem: 'Redeem Reward',
    insufficientPoints: 'Insufficient points',
    needMorePoints: 'You need',
    redeeming: 'Generating voucher...',
    redeemSuccess: 'Reward redeemed!',
    voucherCode: 'Voucher code',
    noRewardsAvailable: 'No active partner rewards right now.',
    noVouchersYet: 'You haven’t redeemed any rewards yet. Scan areas to earn eco points.',
    balanceBefore: 'Current balance',
    balanceAfter: 'Remaining balance',
    viewVouchers: 'View vouchers',
    done: 'Done',
    earnedLabel: 'earned',
    spentLabel: 'redeemed',
    cleanedStatus: 'Cleaned',
    reportedStatus: 'Reported',
    archivedStatus: 'Archived',
    businessUploadTrigger: 'Upload Business Offer',
    businessSheetTitle: 'Business Offers · CloudKit',
    businessSignedInAs: 'Signed in as partner',
    manageBusinessOffers: 'Your published offers',
    uploadOfferBtn: 'Publish Offer to CloudKit',
    offerUploadedToast: 'Business offer published!',
    openFullPortal: 'Open Full Portal',
    portalTrigger: 'Partner & Admin Portal',
    portalTitle: 'Blob Web Portal',
    portalSubtitle: 'Partner reward management and waste zone administration.',
    backToApp: 'Back to Blob',
    partnerRole: 'Business Partner',
    adminRole: 'Blob Admin',
    signIn: 'Sign In',
    signUp: 'Sign Up',
    businessName: 'Business / Brand name',
    email: 'Email',
    password: 'Password',
    city: 'City',
    category: 'Category',
    createPartnerAccount: 'Create Partner Account',
    signInPartner: 'Sign In as Partner',
    signInAdmin: 'Sign In as Super Admin',
    demoPartnerFill: 'Fill demo partner',
    demoAdminFill: 'Fill demo admin',
    invalidCredentials: 'Invalid email or password.',
    emailExists: 'A partner account with this email already exists.',
    accountSuspended: 'This partner account is suspended. Contact Blob support.',
    partnerOverview: 'Rewards & Stats',
    createReward: 'Create Reward',
    editReward: 'Edit Reward',
    rewardTitle: 'Reward title',
    rewardDescription: 'Description & terms',
    pointsCost: 'Points cost',
    stockLimit: 'Stock limit (optional)',
    activeStatus: 'Active',
    inactiveStatus: 'Paused',
    totalRewards: 'Total Rewards',
    activeOffers: 'Active Offers',
    totalRedemptions: 'Redemptions',
    pointsRedeemed: 'Points Redeemed',
    redemptionHistory: 'Redemption History',
    noRedemptionsYet: 'No redemptions recorded yet.',
    saveReward: 'Save Reward',
    deleteReward: 'Delete Reward',
    deleteRewardConfirm: 'Are you sure you want to delete this reward?',
    rewardImageLabel: 'Reward image',
    rewardImageUpload: 'Upload image',
    rewardImageUrlPlaceholder: 'Or paste image URL (https://...)',
    rewardImageRemove: 'Remove',
    rewardImageHint: 'Automatically optimized for mobile display (JPG/PNG/WebP).',
    rewardPreviewLabel: 'Mobile app preview',
    allOffersFilter: 'All',
    activeOffersFilter: 'Active',
    pausedOffersFilter: 'Paused',
    adminConsole: 'Super Admin Console',
    wasteZones: 'Waste Zones',
    partnersTab: 'Partners',
    platformRewards: 'Partner Rewards',
    cloudkitSyncTab: 'CloudKit JS',
    allStatuses: 'All',
    markCleaned: 'Mark Cleaned',
    reopenZone: 'Reopen Zone',
    archiveZone: 'Archive',
    inspectReport: 'Inspect Report',
    deleteZoneConfirm: 'Permanently delete this waste zone report?',
    activatePartner: 'Activate',
    suspendPartner: 'Suspend',
    deletePartnerConfirm: 'Delete this partner account and its rewards?',
  },
};
