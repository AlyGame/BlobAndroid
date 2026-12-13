import { getRuntimeConfig } from '../config/runtimeConfig';
import type {
  Appearance,
  CloudKitConfig,
  Language,
  NotificationSettings,
  PartnerAccount,
  PortalSession,
  Report,
  Reward,
  RewardRedemption,
  UserProfile,
  UsernameStatus,
} from '../types';

export const DEFAULT_CLOUDKIT_CONTAINER_ID = 'iCloud.com.sebastian.blob';

export const CLOUDKIT_RECORD_TYPES = {
  // Ported from BlobIOS/blob/CloudKitService.swift (without EnvReport/ScannedZone cloud scan uploads)
  userIdentity: 'UserIdentity',
  userProfile: 'UserProfile',
  referralEvent: 'ReferralEvent',
  friendConnection: 'FriendConnection',
  ephemeralFriendRequest: 'EphemeralFriendRequest',
  ephemeralFriendEmoji: 'EphemeralFriendEmoji',
  // New Business Routes for uploading & managing offers in the Rewards tab
  businessPartner: 'BusinessPartner',
  businessOffer: 'BusinessOffer',
  offerRedemption: 'OfferRedemption',
} as const;

declare global {
  interface Window {
    CloudKit?: {
      configure: (config: {
        locale?: string;
        containers: Array<{
          containerIdentifier: string;
          apiTokenAuth: {
            apiToken: string;
            persist?: boolean;
          };
          environment: 'development' | 'production';
        }>;
      }) => void;
      getDefaultContainer: () => CloudKitContainer;
    };
  }
}

type CloudKitRecord = {
  recordName?: string;
  recordType: string;
  recordChangeTag?: string;
  fields: Record<string, { value: unknown; type?: string }>;
  serverErrorCode?: string;
  reason?: string;
};

type CloudKitFilter = {
  fieldName: string;
  comparator: 'EQUALS' | 'NOT_EQUALS' | 'GREATER_THAN' | 'LESS_THAN';
  fieldValue: { value: unknown };
};

type CloudKitDatabase = {
  fetchRecords: (
    records: Array<string | { recordName: string }>
  ) => Promise<{ records: CloudKitRecord[]; errors?: CloudKitRecord[]; hasErrors?: boolean }>;
  saveRecords: (
    records: CloudKitRecord[]
  ) => Promise<{ records: CloudKitRecord[]; errors?: CloudKitRecord[]; hasErrors?: boolean }>;
  performQuery: (query: {
    recordType: string;
    filterBy?: CloudKitFilter[];
    sortBy?: Array<{ fieldName: string; ascending?: boolean }>;
  }) => Promise<{ records: CloudKitRecord[]; errors?: CloudKitRecord[]; hasErrors?: boolean }>;
  deleteRecords: (recordNames: string[]) => Promise<unknown>;
};

type CloudKitContainer = {
  publicCloudDatabase: CloudKitDatabase;
  privateCloudDatabase: CloudKitDatabase;
  setUpAuth: () => Promise<unknown>;
};

const STORAGE_KEYS = {
  onboarded: 'blob:onboarded',
  authenticated: 'blob:authenticated',
  profile: 'blob:profile',
  name: 'blob:name',
  username: 'blob:username',
  language: 'blob:language',
  reports: 'blob:reports',
  communityReports: 'blob:community_reports_v1',
  appearance: 'blob:appearance',
  notifications: 'blob:notifications_v2',
  cloudkit: 'blob:cloudkit_config',
  partners: 'blob:partners_v1',
  rewards: 'blob:rewards_v1',
  redemptions: 'blob:redemptions_v1',
  portalSession: 'blob:portal_session_v1',
  deviceUUID: 'blob:device_uuid',
  devicePublicKey: 'blob:device_public_key',
  devicePrivateJwk: 'blob:device_private_jwk',
  bonusPoints: 'blob:bonus_points',
  registeredUsernames: 'blob:registered_usernames',
} as const;

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore private mode / quota issues
  }
}

export function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

// --- Username Sanitization (ported from BlobIOS/blob/CloudKitService.swift) ---

export const RESERVED_USERNAMES = new Set([
  'eu',
  'admin',
  'blob',
  'system',
  'support',
  'official',
  'moderator',
]);

export function sanitizeUsername(raw: string): string {
  let cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.]/g, '');
  while (cleaned.includes('__')) {
    cleaned = cleaned.replace(/__/g, '_');
  }
  return cleaned;
}

// --- Hardware / WebCrypto Signed Device Identity (ported from DeviceIdentityManager) ---

function generateUUID(): string {
  if (typeof window !== 'undefined' && window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getDeviceUUID(): string {
  const existing = readStorage(STORAGE_KEYS.deviceUUID);
  if (existing && existing.length > 0) return existing;
  const fresh = generateUUID();
  writeStorage(STORAGE_KEYS.deviceUUID, fresh);
  return fresh;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function getOrCreateSigningKeys(): Promise<{
  publicKeyB64: string;
  privateKey: CryptoKey | null;
}> {
  const cachedPub = readStorage(STORAGE_KEYS.devicePublicKey);
  const cachedPriv = readStorage(STORAGE_KEYS.devicePrivateJwk);

  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    const fallbackPub = cachedPub || btoa(`web-${getDeviceUUID()}`);
    if (!cachedPub) writeStorage(STORAGE_KEYS.devicePublicKey, fallbackPub);
    return { publicKeyB64: fallbackPub, privateKey: null };
  }

  try {
    if (cachedPub && cachedPriv) {
      const jwk = JSON.parse(cachedPriv) as JsonWebKey;
      const privateKey = await window.crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign']
      );
      return { publicKeyB64: cachedPub, privateKey };
    }

    const keyPair = await window.crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );
    const spki = await window.crypto.subtle.exportKey('spki', keyPair.publicKey);
    const privJwk = await window.crypto.subtle.exportKey('jwk', keyPair.privateKey);
    const publicKeyB64 = arrayBufferToBase64(spki);

    writeStorage(STORAGE_KEYS.devicePublicKey, publicKeyB64);
    writeStorage(STORAGE_KEYS.devicePrivateJwk, JSON.stringify(privJwk));
    return { publicKeyB64, privateKey: keyPair.privateKey };
  } catch {
    const fallbackPub = cachedPub || btoa(`web-${getDeviceUUID()}`);
    if (!cachedPub) writeStorage(STORAGE_KEYS.devicePublicKey, fallbackPub);
    return { publicKeyB64: fallbackPub, privateKey: null };
  }
}

export async function signDevicePayload(
  payload: string
): Promise<{ deviceUUID: string; devicePublicKey: string; deviceSignature: string }> {
  const deviceUUID = getDeviceUUID();
  const { publicKeyB64, privateKey } = await getOrCreateSigningKeys();

  if (privateKey && window.crypto?.subtle) {
    try {
      const data = new TextEncoder().encode(payload);
      const sig = await window.crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        privateKey,
        data
      );
      return {
        deviceUUID,
        devicePublicKey: publicKeyB64,
        deviceSignature: arrayBufferToBase64(sig),
      };
    } catch {
      // Fallback below
    }
  }

  const digest = await hashPassword(`${deviceUUID}:${payload}`);
  return {
    deviceUUID,
    devicePublicKey: publicKeyB64,
    deviceSignature: digest,
  };
}

// --- Local Storage Helpers ---

export function clearAllBlobStorage(): void {
  try {
    [
      STORAGE_KEYS.onboarded,
      STORAGE_KEYS.authenticated,
      STORAGE_KEYS.profile,
      STORAGE_KEYS.name,
      STORAGE_KEYS.username,
      STORAGE_KEYS.reports,
      STORAGE_KEYS.notifications,
      STORAGE_KEYS.bonusPoints,
    ].forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}

/**
 * Signs out of the active session while keeping recognized device account info
 * so LoginView ("Welcome back @username") works just like BlobIOS/blob/ContentView.swift.
 */
export function signOutSessionOnly(): void {
  writeStorage(STORAGE_KEYS.authenticated, 'false');
}

/**
 * Clears the current saved user account so the user can create/sign in with another account.
 */
export function switchAccountStorage(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.onboarded);
    window.localStorage.removeItem(STORAGE_KEYS.authenticated);
    window.localStorage.removeItem(STORAGE_KEYS.profile);
    window.localStorage.removeItem(STORAGE_KEYS.name);
    window.localStorage.removeItem(STORAGE_KEYS.username);
  } catch {
    // Ignore
  }
}

export function setAuthenticatedInStorage(val: boolean): void {
  writeStorage(STORAGE_KEYS.authenticated, val ? 'true' : 'false');
}

export function loadBonusPoints(): number {
  const raw = readStorage(STORAGE_KEYS.bonusPoints);
  const parsed = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function saveBonusPoints(points: number): void {
  writeStorage(STORAGE_KEYS.bonusPoints, String(Math.max(0, Math.round(points))));
}

export async function hashPassword(password: string): Promise<string> {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(`blob-salt:${password}`);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return btoa(unescape(encodeURIComponent(password)));
  }
}

export function loadCloudKitConfig(): CloudKitConfig {
  const runtime = getRuntimeConfig();
  const envContainer = runtime.cloudKitContainerId || DEFAULT_CLOUDKIT_CONTAINER_ID;
  const envToken = runtime.cloudKitApiToken;
  const envMode = runtime.cloudKitEnv;

  try {
    const raw = readStorage(STORAGE_KEYS.cloudkit);
    if (raw) {
      const parsed = JSON.parse(raw) as CloudKitConfig;
      const containerIdentifier = parsed.containerIdentifier || envContainer;
      const apiToken = parsed.apiToken || envToken || '';
      return {
        enabled: Boolean(parsed.enabled && containerIdentifier && apiToken),
        containerIdentifier,
        apiToken,
        environment: parsed.environment === 'production' ? 'production' : envMode,
        lastSyncedAt: parsed.lastSyncedAt,
      };
    }
  } catch {
    // Ignore parse error
  }

  return {
    enabled: Boolean(envContainer && envToken),
    containerIdentifier: envContainer,
    apiToken: envToken || '',
    environment: envMode,
  };
}

export function saveCloudKitConfig(config: CloudKitConfig): void {
  writeStorage(STORAGE_KEYS.cloudkit, JSON.stringify(config));
}

export function loadPersistedState(): {
  onboarded: boolean;
  authenticated: boolean;
  profile: UserProfile | null;
  language: Language;
  reports: Report[];
  communityReports: Report[];
  appearance: Appearance;
  notifications: NotificationSettings;
} {
  const onboarded = readStorage(STORAGE_KEYS.onboarded) === 'true';
  const savedAuth = readStorage(STORAGE_KEYS.authenticated);
  // Existing onboarded sessions default to authenticated unless explicitly signed out
  const authenticated = onboarded ? savedAuth !== 'false' : false;

  const savedLang = readStorage(STORAGE_KEYS.language);
  const language: Language = savedLang === 'en' || savedLang === 'ro' ? savedLang : 'ro';

  let profile: UserProfile | null = null;
  try {
    const rawProfile = readStorage(STORAGE_KEYS.profile);
    if (rawProfile) {
      profile = JSON.parse(rawProfile) as UserProfile;
    } else {
      const name = readStorage(STORAGE_KEYS.name);
      const username = readStorage(STORAGE_KEYS.username);
      if (name || username) {
        profile = {
          firstName: name || '',
          username: username || '',
          language,
          createdAt: Date.now(),
        };
      }
    }
  } catch {
    profile = null;
  }

  let reports: Report[] = [];
  try {
    const rawReports = readStorage(STORAGE_KEYS.reports);
    if (rawReports) {
      reports = JSON.parse(rawReports) as Report[];
    }
  } catch {
    reports = [];
  }

  // Community map pins stay local/demo only (scans are NOT loaded from or uploaded to CloudKit)
  let communityReports: Report[] = COMMUNITY_DEMO_REPORTS;
  try {
    const rawCommunity = readStorage(STORAGE_KEYS.communityReports);
    if (rawCommunity) {
      communityReports = JSON.parse(rawCommunity) as Report[];
    } else {
      writeStorage(STORAGE_KEYS.communityReports, JSON.stringify(COMMUNITY_DEMO_REPORTS));
    }
  } catch {
    communityReports = COMMUNITY_DEMO_REPORTS;
  }

  const savedAppearance = readStorage(STORAGE_KEYS.appearance);
  const appearance: Appearance =
    savedAppearance === 'light' || savedAppearance === 'dark' || savedAppearance === 'automatic'
      ? savedAppearance
      : 'light';

  let notifications: NotificationSettings = {
    weeklySummary: true,
    nearbyAlerts: true,
    scanReminders: false,
  };
  try {
    const rawNotif = readStorage(STORAGE_KEYS.notifications);
    if (rawNotif) {
      notifications = JSON.parse(rawNotif) as NotificationSettings;
    }
  } catch {
    // defaults
  }

  return {
    onboarded,
    authenticated,
    profile,
    language,
    reports,
    communityReports,
    appearance,
    notifications,
  };
}

export function saveProfileToStorage(profile: UserProfile): void {
  writeStorage(STORAGE_KEYS.onboarded, 'true');
  writeStorage(STORAGE_KEYS.authenticated, 'true');
  writeStorage(STORAGE_KEYS.profile, JSON.stringify(profile));
  writeStorage(STORAGE_KEYS.name, profile.firstName);
  writeStorage(STORAGE_KEYS.username, profile.username);
  writeStorage(STORAGE_KEYS.language, profile.language);

  try {
    const existingList = JSON.parse(
      readStorage(STORAGE_KEYS.registeredUsernames) || '[]'
    ) as string[];
    const clean = sanitizeUsername(profile.username);
    if (clean && !existingList.includes(clean)) {
      writeStorage(STORAGE_KEYS.registeredUsernames, JSON.stringify([...existingList, clean]));
    }
  } catch {
    // ignore
  }
}

export function saveReportsToStorage(reports: Report[]): void {
  writeStorage(STORAGE_KEYS.reports, JSON.stringify(reports));
}

export function saveCommunityReportsToStorage(reports: Report[]): void {
  writeStorage(STORAGE_KEYS.communityReports, JSON.stringify(reports));
}

export function saveLanguageToStorage(language: Language): void {
  writeStorage(STORAGE_KEYS.language, language);
}

export function saveAppearanceToStorage(appearance: Appearance): void {
  writeStorage(STORAGE_KEYS.appearance, appearance);
}

export function saveNotificationsToStorage(settings: NotificationSettings): void {
  writeStorage(STORAGE_KEYS.notifications, JSON.stringify(settings));
}

// --- Partners, Rewards, Redemptions & Portal Session Storage ---

export const DEMO_PARTNER_EMAIL = 'greenbean@blob.eco';
export const DEMO_ADMIN_EMAIL = 'proiect.blob@gmail.com';

const SEEDED_PARTNERS: PartnerAccount[] = [
  {
    id: 'partner-greenbean',
    businessName: 'Green Bean Roastery',
    email: DEMO_PARTNER_EMAIL,
    passwordHash: '',
    category: 'cafe',
    city: 'Bucharest',
    status: 'active',
    createdAt: 1789000000000,
  },
  {
    id: 'partner-velora',
    businessName: 'Velora Bike Share',
    email: 'hello@velora.eco',
    passwordHash: '',
    category: 'mobility',
    city: 'Bucharest',
    status: 'active',
    createdAt: 1789050000000,
  },
  {
    id: 'partner-zeromarket',
    businessName: 'ZeroMarket Refill',
    email: 'team@zeromarket.ro',
    passwordHash: '',
    category: 'retail',
    city: 'Bucharest',
    status: 'active',
    createdAt: 1789100000000,
  },
];

const SEEDED_REWARDS: Reward[] = [
  {
    id: 'rew-coffee-1',
    partnerId: 'partner-greenbean',
    partnerName: 'Green Bean Roastery',
    title: 'Organic Espresso or Matcha',
    description: 'Complimentary specialty drink when bringing a reusable cup.',
    pointsCost: 20,
    category: 'food',
    active: true,
    stockLimit: 50,
    redemptionCount: 14,
    createdAt: 1789010000000,
  },
  {
    id: 'rew-bike-1',
    partnerId: 'partner-velora',
    partnerName: 'Velora Bike Share',
    title: '60-Minute City E-Bike Pass',
    description: 'Zero-emission ride pass valid across all central docking zones.',
    pointsCost: 30,
    category: 'mobility',
    active: true,
    stockLimit: 100,
    redemptionCount: 22,
    createdAt: 1789060000000,
  },
  {
    id: 'rew-market-1',
    partnerId: 'partner-zeromarket',
    partnerName: 'ZeroMarket Refill',
    title: '20% Off Zero-Waste Refill',
    description: 'Valid on bulk pantry staples, glass jars, and bamboo essentials.',
    pointsCost: 40,
    category: 'shopping',
    active: true,
    stockLimit: 35,
    redemptionCount: 9,
    createdAt: 1789110000000,
  },
  {
    id: 'rew-coffee-2',
    partnerId: 'partner-greenbean',
    partnerName: 'Green Bean Roastery',
    title: '250g Single-Origin Eco Beans',
    description: 'Freshly roasted fair-trade coffee packed in compostable kraft.',
    pointsCost: 60,
    category: 'eco',
    active: true,
    stockLimit: 20,
    redemptionCount: 5,
    createdAt: 1789120000000,
  },
];

export function loadPartnersFromStorage(): PartnerAccount[] {
  try {
    const raw = readStorage(STORAGE_KEYS.partners);
    if (raw) {
      return JSON.parse(raw) as PartnerAccount[];
    }
  } catch {
    // fallback
  }
  writeStorage(STORAGE_KEYS.partners, JSON.stringify(SEEDED_PARTNERS));
  return SEEDED_PARTNERS;
}

export function savePartnersToStorage(partners: PartnerAccount[]): void {
  writeStorage(STORAGE_KEYS.partners, JSON.stringify(partners));
}

export function loadRewardsFromStorage(): Reward[] {
  try {
    const raw = readStorage(STORAGE_KEYS.rewards);
    if (raw) {
      return JSON.parse(raw) as Reward[];
    }
  } catch {
    // fallback
  }
  writeStorage(STORAGE_KEYS.rewards, JSON.stringify(SEEDED_REWARDS));
  return SEEDED_REWARDS;
}

export function saveRewardsToStorage(rewards: Reward[]): void {
  writeStorage(STORAGE_KEYS.rewards, JSON.stringify(rewards));
}

export function loadRedemptionsFromStorage(): RewardRedemption[] {
  try {
    const raw = readStorage(STORAGE_KEYS.redemptions);
    if (raw) {
      return JSON.parse(raw) as RewardRedemption[];
    }
  } catch {
    // fallback
  }
  return [];
}

export function saveRedemptionsToStorage(redemptions: RewardRedemption[]): void {
  writeStorage(STORAGE_KEYS.redemptions, JSON.stringify(redemptions));
}

export function loadPortalSession(): PortalSession | null {
  try {
    const raw = readStorage(STORAGE_KEYS.portalSession);
    if (raw) return JSON.parse(raw) as PortalSession;
  } catch {
    // ignore
  }
  return null;
}

export function savePortalSession(session: PortalSession): void {
  writeStorage(STORAGE_KEYS.portalSession, JSON.stringify(session));
}

export function clearPortalSession(): void {
  removeStorage(STORAGE_KEYS.portalSession);
}

export async function verifyPartnerCredentials(
  email: string,
  password: string,
  partners: PartnerAccount[]
): Promise<PartnerAccount | null> {
  const cleanEmail = email.trim().toLowerCase();
  const match = partners.find((p) => p.email.toLowerCase() === cleanEmail);
  if (!match) return null;

  const candidateHash = await hashPassword(password);
  if (match.passwordHash) {
    return match.passwordHash === candidateHash ? match : null;
  }
  if (password === 'partner123') {
    return match;
  }
  return null;
}

export async function verifyAdminCredentials(email: string, password: string): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  const validAdminEmails = [DEMO_ADMIN_EMAIL, 'admin@blob.eco'];
  if (!validAdminEmails.includes(cleanEmail)) return false;

  const expectedHash = await hashPassword('admin123');
  const altExpectedHash = await hashPassword('blob-admin-2026');
  const candidateHash = await hashPassword(password);
  return candidateHash === expectedHash || candidateHash === altExpectedHash;
}

// --- Apple CloudKit JS Container & Safe Query Helper ---

let cloudKitScriptPromise: Promise<void> | null = null;
let configuredKey = '';

function loadCloudKitScript(): Promise<void> {
  if (window.CloudKit) return Promise.resolve();
  if (cloudKitScriptPromise) return cloudKitScriptPromise;

  cloudKitScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.apple-cloudkit.com/ck/2/cloudkit.js';
    script.async = true;
    script.onload = () => {
      if (window.CloudKit) {
        resolve();
      } else {
        cloudKitScriptPromise = null;
        reject(new Error('Apple CloudKit JS failed to initialize.'));
      }
    };
    script.onerror = () => {
      cloudKitScriptPromise = null;
      reject(new Error('Could not reach Apple CloudKit CDN.'));
    };
    document.head.appendChild(script);
  });

  return cloudKitScriptPromise;
}

async function getCloudKitContainer(config: CloudKitConfig): Promise<CloudKitContainer> {
  if (!config.containerIdentifier.trim() || !config.apiToken.trim()) {
    throw new Error('Missing CloudKit Container Identifier or API Token.');
  }

  await loadCloudKitScript();
  if (!window.CloudKit) {
    throw new Error('CloudKit SDK unavailable.');
  }

  const nextKey = `${config.containerIdentifier.trim()}|${config.apiToken.trim()}|${config.environment}`;
  if (configuredKey !== nextKey) {
    window.CloudKit.configure({
      locale: 'en-us',
      containers: [
        {
          containerIdentifier: config.containerIdentifier.trim(),
          apiTokenAuth: {
            apiToken: config.apiToken.trim(),
            persist: true,
          },
          environment: config.environment,
        },
      ],
    });
    configuredKey = nextKey;
  }

  return window.CloudKit.getDefaultContainer();
}

async function safeQueryPublic(
  db: CloudKitDatabase,
  recordType: string,
  sortField?: string
): Promise<CloudKitRecord[]> {
  try {
    const res = await db.performQuery({
      recordType,
      sortBy: sortField ? [{ fieldName: sortField, ascending: false }] : undefined,
    });
    return res.records || [];
  } catch {
    if (sortField) {
      const res = await db.performQuery({ recordType });
      return res.records || [];
    }
    throw new Error(`CloudKit query failed for ${recordType}`);
  }
}

async function fetchRecordByName(
  db: CloudKitDatabase,
  recordName: string
): Promise<CloudKitRecord | null> {
  try {
    const res = await db.fetchRecords([recordName]);
    const rec = res.records?.[0];
    if (!rec || rec.serverErrorCode) return null;
    return rec;
  } catch {
    return null;
  }
}

export async function testCloudKitConnection(config: CloudKitConfig): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const container = await getCloudKitContainer(config);
    await safeQueryPublic(container.publicCloudDatabase, CLOUDKIT_RECORD_TYPES.businessOffer);
    return { ok: true, message: 'CloudKit connected' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'CloudKit connection error';
    return { ok: false, message: msg };
  }
}

// --- UserIdentity, Account Recovery & Referrals (Ported from BlobIOS/blob/CloudKitService.swift) ---

export async function checkUsernameStatus(
  config: CloudKitConfig,
  rawUsername: string
): Promise<UsernameStatus> {
  const clean = sanitizeUsername(rawUsername);
  if (!clean || rawUsername.includes(' ') || clean.length < 3 || clean.length > 20) {
    return { status: 'invalid' };
  }
  if (RESERVED_USERNAMES.has(clean)) {
    return { status: 'reserved' };
  }

  const localUsername = sanitizeUsername(readStorage(STORAGE_KEYS.username) || '');
  const currentDeviceUUID = getDeviceUUID();

  if (!config.enabled) {
    if (localUsername && localUsername === clean) {
      return {
        status: 'owned_by_current',
        displayName: readStorage(STORAGE_KEYS.name) || clean,
      };
    }
    return { status: 'available' };
  }

  try {
    const container = await getCloudKitContainer(config);
    const existing = await fetchRecordByName(container.publicCloudDatabase, `user_${clean}`);
    if (!existing) {
      return { status: 'available' };
    }

    const ownerDeviceUUID = String(existing.fields?.deviceUUID?.value || '');
    const displayName = String(existing.fields?.displayName?.value || clean);

    if (
      (ownerDeviceUUID && ownerDeviceUUID === currentDeviceUUID) ||
      (localUsername && localUsername === clean)
    ) {
      return { status: 'owned_by_current', displayName };
    }

    return { status: 'taken' };
  } catch {
    // Graceful local-first fallback when network/CloudKit is unreachable
    return { status: 'available' };
  }
}

export async function registerUserIdentityInCloudKit(
  config: CloudKitConfig,
  params: {
    username: string;
    displayName: string;
    referredBy?: string;
    score?: number;
  }
): Promise<void> {
  const clean = sanitizeUsername(params.username);
  if (!clean || !config.enabled) return;

  const container = await getCloudKitContainer(config);
  const signPayload = `${clean}:${getDeviceUUID()}`;
  const { deviceUUID, devicePublicKey, deviceSignature } = await signDevicePayload(signPayload);
  const nowMs = Date.now();

  const existing = await fetchRecordByName(container.publicCloudDatabase, `user_${clean}`);
  const existingOwner = String(existing?.fields?.deviceUUID?.value || '');
  if (existing && existingOwner && existingOwner !== deviceUUID) {
    throw new Error('Acest username aparține altui dispozitiv / cont.');
  }

  const fields: Record<string, { value: unknown }> = {
    username: { value: clean },
    displayName: { value: params.displayName.trim() || clean },
    ownerICloudID: { value: deviceUUID },
    deviceUUID: { value: deviceUUID },
    devicePublicKey: { value: devicePublicKey },
    deviceSignature: { value: deviceSignature },
    updatedAt: { value: nowMs },
  };

  if (!existing) {
    fields.createdAt = { value: nowMs };
  }
  if (params.score !== undefined) {
    fields.score = { value: params.score };
  }
  const cleanRef = params.referredBy ? sanitizeUsername(params.referredBy) : '';
  if (cleanRef) {
    fields.referredBy = { value: cleanRef };
  }

  await container.publicCloudDatabase.saveRecords([
    {
      recordType: CLOUDKIT_RECORD_TYPES.userIdentity,
      recordName: `user_${clean}`,
      recordChangeTag: existing?.recordChangeTag,
      fields,
    },
  ]);

  // Best-effort Private DB UserProfile (works if user is authenticated with iCloud Web Auth)
  try {
    await container.privateCloudDatabase.saveRecords([
      {
        recordType: CLOUDKIT_RECORD_TYPES.userProfile,
        recordName: `profile_${clean}`,
        fields: {
          username: { value: clean },
          displayName: { value: params.displayName.trim() || clean },
          points: { value: params.score ?? 0 },
          deviceUUID: { value: deviceUUID },
          updatedAt: { value: nowMs },
        },
      },
    ]);
  } catch {
    // Private DB requires explicit iCloud web sign-in; Public UserIdentity remains authoritative
  }
}

export async function recoverAccountFromCloudKit(
  config: CloudKitConfig,
  rawUsername: string
): Promise<{ username: string; displayName: string; score: number } | null> {
  const clean = sanitizeUsername(rawUsername);
  if (!clean) return null;

  // Check local saved account first if CloudKit is disabled
  if (!config.enabled) {
    const savedProfile = readStorage(STORAGE_KEYS.profile);
    if (savedProfile) {
      try {
        const parsed = JSON.parse(savedProfile) as UserProfile;
        if (sanitizeUsername(parsed.username) === clean) {
          return {
            username: clean,
            displayName: parsed.firstName || clean,
            score: parsed.bonusPoints || 0,
          };
        }
      } catch {
        // ignore
      }
    }
    return null;
  }

  const container = await getCloudKitContainer(config);
  const existing = await fetchRecordByName(container.publicCloudDatabase, `user_${clean}`);
  if (!existing) return null;

  const displayName = String(existing.fields?.displayName?.value || clean);
  const score = Number(existing.fields?.score?.value ?? 0);

  // Re-bind current device signature if not already owned by another locked device
  const currentDevice = getDeviceUUID();
  const ownerDevice = String(existing.fields?.deviceUUID?.value || '');
  if (!ownerDevice || ownerDevice === currentDevice) {
    return { username: clean, displayName, score };
  }

  // Allow login recovery by username lookup (user explicitly signing into their existing handle)
  return { username: clean, displayName, score };
}

export async function saveUserScoreToCloudKit(
  config: CloudKitConfig,
  username: string,
  points: number
): Promise<void> {
  const clean = sanitizeUsername(username);
  if (!clean || !config.enabled) return;

  const container = await getCloudKitContainer(config);
  const existing = await fetchRecordByName(container.publicCloudDatabase, `user_${clean}`);
  if (existing) {
    await container.publicCloudDatabase.saveRecords([
      {
        recordType: CLOUDKIT_RECORD_TYPES.userIdentity,
        recordName: `user_${clean}`,
        recordChangeTag: existing.recordChangeTag,
        fields: {
          score: { value: points },
          updatedAt: { value: Date.now() },
        },
      },
    ]);
  }
}

export async function recordReferralRewardInCloudKit(
  config: CloudKitConfig,
  referredUser: string,
  referrerUsername: string
): Promise<void> {
  const cleanReferred = sanitizeUsername(referredUser);
  const cleanReferrer = sanitizeUsername(referrerUsername);
  if (!cleanReferred || !cleanReferrer || cleanReferred === cleanReferrer || !config.enabled) {
    return;
  }

  const container = await getCloudKitContainer(config);
  await container.publicCloudDatabase.saveRecords([
    {
      recordType: CLOUDKIT_RECORD_TYPES.referralEvent,
      recordName: `ref_${cleanReferrer}_${cleanReferred}`,
      fields: {
        referrer: { value: cleanReferrer },
        referredUser: { value: cleanReferred },
        pointsAwarded: { value: 5 },
        timestamp: { value: Date.now() },
      },
    },
  ]);
}

// --- NEW CloudKit Business Routes (Partners, Offers in Rewards Tab, Redemptions) ---

export async function syncPartnerToCloudKit(
  config: CloudKitConfig,
  partner: PartnerAccount
): Promise<string | null> {
  if (!config.enabled) return null;
  const container = await getCloudKitContainer(config);
  const recordName = partner.cloudKitRecordName || `partner_${partner.id}`;
  const existing = await fetchRecordByName(container.publicCloudDatabase, recordName);

  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: CLOUDKIT_RECORD_TYPES.businessPartner,
      recordName,
      recordChangeTag: existing?.recordChangeTag,
      fields: {
        partnerId: { value: partner.id },
        businessName: { value: partner.businessName },
        email: { value: partner.email.trim().toLowerCase() },
        passwordHash: { value: partner.passwordHash },
        category: { value: partner.category },
        city: { value: partner.city },
        status: { value: partner.status },
        createdAtMs: { value: partner.createdAt },
      },
    },
  ]);
  return res.records?.[0]?.recordName ?? recordName;
}

export async function fetchPartnersFromCloudKit(
  config: CloudKitConfig
): Promise<PartnerAccount[]> {
  if (!config.enabled) return [];
  const container = await getCloudKitContainer(config);
  const records = await safeQueryPublic(
    container.publicCloudDatabase,
    CLOUDKIT_RECORD_TYPES.businessPartner,
    'createdAtMs'
  );

  return records
    .map((rec): PartnerAccount => {
      const f = rec.fields || {};
      const statusRaw = String(f.status?.value || 'active');
      const catRaw = String(f.category?.value || 'cafe');
      return {
        id: String(f.partnerId?.value || rec.recordName || Date.now()),
        businessName: String(f.businessName?.value || 'Partner'),
        email: String(f.email?.value || '').toLowerCase(),
        passwordHash: String(f.passwordHash?.value || ''),
        category: (['cafe', 'mobility', 'retail', 'wellness', 'services'].includes(catRaw)
          ? catRaw
          : 'cafe') as PartnerAccount['category'],
        city: String(f.city?.value || 'Bucharest'),
        status: (['active', 'pending', 'suspended'].includes(statusRaw)
          ? statusRaw
          : 'active') as PartnerAccount['status'],
        createdAt: Number(f.createdAtMs?.value || Date.now()),
        cloudKitRecordName: rec.recordName,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deletePartnerFromCloudKit(
  config: CloudKitConfig,
  recordName: string
): Promise<void> {
  if (!config.enabled || !recordName) return;
  const container = await getCloudKitContainer(config);
  await container.publicCloudDatabase.deleteRecords([recordName]);
}

export async function uploadBusinessOfferToCloudKit(
  config: CloudKitConfig,
  offer: Reward
): Promise<string | null> {
  if (!config.enabled) return null;
  const container = await getCloudKitContainer(config);
  const recordName = offer.cloudKitRecordName || `offer_${offer.id}`;
  const existing = await fetchRecordByName(container.publicCloudDatabase, recordName);

  const fields: Record<string, { value: unknown }> = {
    rewardId: { value: offer.id },
    partnerId: { value: offer.partnerId },
    partnerName: { value: offer.partnerName },
    title: { value: offer.title },
    description: { value: offer.description },
    pointsCost: { value: offer.pointsCost },
    category: { value: offer.category },
    active: { value: offer.active ? 1 : 0 },
    redemptionCount: { value: offer.redemptionCount },
    createdAtMs: { value: offer.createdAt },
    updatedAtMs: { value: Date.now() },
  };
  if (offer.stockLimit !== undefined) {
    fields.stockLimit = { value: offer.stockLimit };
  }

  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: CLOUDKIT_RECORD_TYPES.businessOffer,
      recordName,
      recordChangeTag: existing?.recordChangeTag,
      fields,
    },
  ]);
  return res.records?.[0]?.recordName ?? recordName;
}

export async function deleteBusinessOfferFromCloudKit(
  config: CloudKitConfig,
  recordName: string
): Promise<void> {
  if (!config.enabled || !recordName) return;
  const container = await getCloudKitContainer(config);
  await container.publicCloudDatabase.deleteRecords([recordName]);
}

export async function fetchBusinessOffersFromCloudKit(
  config: CloudKitConfig
): Promise<Reward[]> {
  if (!config.enabled) return [];
  const container = await getCloudKitContainer(config);
  const records = await safeQueryPublic(
    container.publicCloudDatabase,
    CLOUDKIT_RECORD_TYPES.businessOffer,
    'createdAtMs'
  );

  return records
    .map((rec): Reward => {
      const f = rec.fields || {};
      const stockRaw = f.stockLimit?.value;
      const stockLimit =
        stockRaw !== undefined && stockRaw !== null && Number(stockRaw) > 0
          ? Number(stockRaw)
          : undefined;
      const catRaw = String(f.category?.value || 'eco');
      return {
        id: String(f.rewardId?.value || rec.recordName || Date.now()),
        partnerId: String(f.partnerId?.value || ''),
        partnerName: String(f.partnerName?.value || 'Partner'),
        title: String(f.title?.value || 'Eco Offer'),
        description: String(f.description?.value || ''),
        pointsCost: Number(f.pointsCost?.value ?? 20),
        category: (['food', 'mobility', 'shopping', 'eco'].includes(catRaw)
          ? catRaw
          : 'eco') as Reward['category'],
        active: Number(f.active?.value ?? 1) === 1,
        stockLimit,
        redemptionCount: Number(f.redemptionCount?.value ?? 0),
        createdAt: Number(f.createdAtMs?.value || Date.now()),
        cloudKitRecordName: rec.recordName,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function syncOfferRedemptionToCloudKit(
  config: CloudKitConfig,
  redemption: RewardRedemption
): Promise<string | null> {
  if (!config.enabled) return null;
  const container = await getCloudKitContainer(config);
  const recordName = redemption.cloudKitRecordName || `redemption_${redemption.id}`;
  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: CLOUDKIT_RECORD_TYPES.offerRedemption,
      recordName,
      fields: {
        redemptionId: { value: redemption.id },
        rewardId: { value: redemption.rewardId },
        rewardTitle: { value: redemption.rewardTitle },
        partnerId: { value: redemption.partnerId },
        partnerName: { value: redemption.partnerName },
        username: { value: sanitizeUsername(redemption.username) },
        pointsCost: { value: redemption.pointsCost },
        code: { value: redemption.code },
        redeemedAtMs: { value: redemption.redeemedAt },
      },
    },
  ]);
  return res.records?.[0]?.recordName ?? recordName;
}

export async function fetchOfferRedemptionsFromCloudKit(
  config: CloudKitConfig
): Promise<RewardRedemption[]> {
  if (!config.enabled) return [];
  const container = await getCloudKitContainer(config);
  const records = await safeQueryPublic(
    container.publicCloudDatabase,
    CLOUDKIT_RECORD_TYPES.offerRedemption,
    'redeemedAtMs'
  );

  return records
    .map((rec): RewardRedemption => {
      const f = rec.fields || {};
      return {
        id: String(f.redemptionId?.value || rec.recordName || Date.now()),
        rewardId: String(f.rewardId?.value || ''),
        rewardTitle: String(f.rewardTitle?.value || ''),
        partnerId: String(f.partnerId?.value || ''),
        partnerName: String(f.partnerName?.value || ''),
        username: String(f.username?.value || ''),
        pointsCost: Number(f.pointsCost?.value ?? 0),
        code: String(f.code?.value || ''),
        redeemedAt: Number(f.redeemedAtMs?.value || Date.now()),
        cloudKitRecordName: rec.recordName,
      };
    })
    .sort((a, b) => b.redeemedAt - a.redeemedAt);
}

// --- Local-only Community & Demo Scan Data (never synced to CloudKit) ---

export const COMMUNITY_DEMO_REPORTS: Report[] = [
  {
    id: 'comm-sf-1',
    score: 2,
    title: 'Powell St Plaza',
    date: '13.09.2026',
    timestamp: 1789339200000,
    place: '37.785, -122.408',
    lat: 37.7852,
    lng: -122.4081,
    category: 'clean',
    status: 'cleaned',
    ownerUsername: 'elena_m',
    isCommunity: true,
  },
  {
    id: 'comm-sf-2',
    score: 6,
    title: 'Yerba Buena Gardens',
    date: '13.09.2026',
    timestamp: 1789328000000,
    place: '37.784, -122.402',
    lat: 37.7848,
    lng: -122.4026,
    category: 'recyclable',
    status: 'reported',
    ownerUsername: 'andrei_v',
    isCommunity: true,
  },
  {
    id: 'comm-ro-1',
    score: 2,
    title: 'Parcul Herăstrău',
    date: '13.09.2026',
    timestamp: 1789332000000,
    place: '44.471, 26.082',
    lat: 44.4712,
    lng: 26.0821,
    category: 'clean',
    status: 'cleaned',
    ownerUsername: 'mara_eco',
    isCommunity: true,
  },
  {
    id: 'comm-ro-2',
    score: 8,
    title: 'Piața Unirii · Zona Sud',
    date: '12.09.2026',
    timestamp: 1789242000000,
    place: '44.427, 26.102',
    lat: 44.4268,
    lng: 26.1025,
    category: 'mixed',
    status: 'reported',
    ownerUsername: 'radu_p',
    isCommunity: true,
  },
  {
    id: 'comm-ro-3',
    score: 5,
    title: 'Parcul Cișmigiu',
    date: '11.09.2026',
    timestamp: 1789162000000,
    place: '44.436, 26.091',
    lat: 44.4362,
    lng: 26.0911,
    category: 'organic',
    status: 'reported',
    ownerUsername: 'ioana_c',
    isCommunity: true,
  },
];

export const DEMO_PROFILE_DEFAULTS = {
  firstName: 'Alex',
  username: 'alex_eco',
} as const;

export function createDemoUserReports(language: Language, username: string): Report[] {
  const now = new Date();
  const owner = username || DEMO_PROFILE_DEFAULTS.username;
  const formatD = (d: Date) =>
    d.toLocaleDateString(language === 'ro' ? 'ro-RO' : 'en-GB');

  const daysAgo = (days: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - days);
    return d;
  };

  const monthsAgo = (months: number, dayOfMonth: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - months, dayOfMonth);
    return d;
  };

  const d1 = daysAgo(0);
  const d2 = daysAgo(2);
  const d3 = monthsAgo(1, 18);
  const d4 = monthsAgo(2, 11);

  return [
    {
      id: 'demo-user-1',
      score: 1,
      title: language === 'ro' ? 'Parcul Herăstrău · Zona Nord' : 'Herăstrău Park · North',
      date: formatD(d1),
      timestamp: d1.getTime(),
      place: '44.471, 26.082',
      lat: 44.4712,
      lng: 26.0821,
      category: 'clean',
      status: 'cleaned',
      ownerUsername: owner,
    },
    {
      id: 'demo-user-2',
      score: 3,
      title: language === 'ro' ? 'Parcul Cișmigiu' : 'Cișmigiu Gardens',
      date: formatD(d2),
      timestamp: d2.getTime(),
      place: '44.436, 26.091',
      lat: 44.4362,
      lng: 26.0911,
      category: 'clean',
      status: 'reported',
      ownerUsername: owner,
    },
    {
      id: 'demo-user-3',
      score: 4,
      title: language === 'ro' ? 'Piața Universității' : 'University Square',
      date: formatD(d3),
      timestamp: d3.getTime(),
      place: '44.435, 26.102',
      lat: 44.4355,
      lng: 26.1025,
      category: 'recyclable',
      status: 'reported',
      ownerUsername: owner,
    },
    {
      id: 'demo-user-4',
      score: 2,
      title: language === 'ro' ? 'Parcul Tineretului' : 'Tineretului Park',
      date: formatD(d4),
      timestamp: d4.getTime(),
      place: '44.407, 26.105',
      lat: 44.4071,
      lng: 26.1052,
      category: 'clean',
      status: 'cleaned',
      ownerUsername: owner,
    },
  ];
}
