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
    passwordMismatch: string;
    passwordShort: string;
    nameShort: string;
    usernameShort: string;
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
    demoSetup: string;
    passwordOptional: string;
    includeDemoData: string;
    enterDemo: string;
    continueDemo: string;
    demoFootnote: string;
    demoQuickHint: string;
    // Rewards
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
      'Scanează deșeurile, monitorizează eco score-ul și contribuie activ la o comunitate mai curată.',
    profileSetup: 'CONFIGURARE PROFIL',
    language: 'Limbă',
    languageName: 'Română',
    firstName: 'Prenume',
    username: 'Nume de utilizator',
    passwordHint: 'Parolă (min. 6 caractere)',
    confirmPassword: 'Confirmă parola',
    continue: 'Continuă',
    passwordMismatch: 'Parolele nu coincid.',
    passwordShort: 'Parola trebuie să aibă cel puțin 6 caractere.',
    nameShort: 'Introdu prenumele (cel puțin 2 caractere).',
    usernameShort: 'Numele de utilizator trebuie să aibă cel puțin 3 caractere.',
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
    helpStepScanTitle: '1. Scanează o zonă',
    helpStepScanBody: 'Folosește camera sau încarcă o fotografie din zona verificată.',
    helpStepMapTitle: '2. Urmărește harta și scorul',
    helpStepMapBody: 'Vezi zonele tale și ale comunității direct pe hartă.',
    helpStepRewardsTitle: '3. Câștigă și revendică puncte',
    helpStepRewardsBody: 'Primești +10 puncte la fiecare raport salvat pentru recompense eco.',
    privacyDesc:
      'Scanările, Eco Score-ul și preferințele tale rămân private pe dispozitivul tău. Poți șterge profilul și datele salvate oricând.',
    privacyLocalTitle: 'Stocare pe dispozitiv',
    privacyLocalBody: 'Rapoartele și setările tale sunt păstrate local, fără urmărire externă.',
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
    demoSetup: 'Autentificare Demo',
    passwordOptional: 'Parolă (opțională în demo)',
    includeDemoData: 'Populează cu date demo',
    enterDemo: 'Intră în modul Demo',
    continueDemo: 'Continuă în Demo',
    demoFootnote:
      'Mod demo local · Fără bază de date conectată încă. Poți explora toată interfața instant.',
    demoQuickHint:
      'Lasă câmpurile libere pentru acces instant ca @alex_eco sau personalizează contul.',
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
    profileSetup: 'PROFILE SETUP',
    language: 'Language',
    languageName: 'English',
    firstName: 'First Name',
    username: 'Username',
    passwordHint: 'Password (min. 6 characters)',
    confirmPassword: 'Confirm password',
    continue: 'Continue',
    passwordMismatch: 'Passwords do not match.',
    passwordShort: 'Password must be at least 6 characters.',
    nameShort: 'Enter your first name (at least 2 characters).',
    usernameShort: 'Username must be at least 3 characters.',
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
    helpStepScanTitle: '1. Scan an area',
    helpStepScanBody: 'Use your camera or upload a photo of the area you want to report.',
    helpStepMapTitle: '2. Track Eco Score & Map',
    helpStepMapBody: 'Browse your scans and community reports on the interactive map.',
    helpStepRewardsTitle: '3. Earn & redeem points',
    helpStepRewardsBody: 'Earn +10 points for every saved scan and unlock partner rewards.',
    privacyDesc:
      'Your scans, Eco Score, and preferences stay private on your device. You can delete your profile and saved data at any time.',
    privacyLocalTitle: 'On-device storage',
    privacyLocalBody: 'Your reports and preferences are stored locally without external tracking.',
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
    demoSetup: 'Demo Sign In',
    passwordOptional: 'Password (optional in demo)',
    includeDemoData: 'Include demo data',
    enterDemo: 'Enter Demo Mode',
    continueDemo: 'Continue to Demo',
    demoFootnote:
      'Local demo mode · No database connected yet. Explore the full interface right away.',
    demoQuickHint:
      'Leave fields blank for instant access as @alex_eco or customize your account.',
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
