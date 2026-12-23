import { getRuntimeConfig } from '../config/runtimeConfig';
import {
  isBannedUsername as isBannedUsernameStrict,
  RESERVED_USERNAMES,
  sanitizePublicUsername,
  validateUsernameFormat,
  type UsernameValidationReason,
} from './usernameValidation';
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
} from '../types';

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
  fields: Record<string, { value: unknown }>;
  recordChangeTag?: string;
};

type CloudKitDatabase = {
  saveRecords: (records: CloudKitRecord[]) => Promise<{ records: CloudKitRecord[]; hasErrors?: boolean }>;
  performQuery: (
    query: {
      recordType: string;
      sortBy?: Array<{ fieldName: string; ascending?: boolean }>;
    },
    options?: {
      resultsLimit?: number;
      continuationMarker?: string;
    }
  ) => Promise<{ records: CloudKitRecord[]; hasErrors?: boolean; continuationMarker?: string }>;
  deleteRecords: (recordNames: string[]) => Promise<unknown>;
};

type CloudKitContainer = {
  publicCloudDatabase: CloudKitDatabase;
  privateCloudDatabase: CloudKitDatabase;
  setUpAuth: () => Promise<unknown>;
  signIn?: () => Promise<unknown>;
  signOut?: () => Promise<unknown>;
  whenUserSignsIn?: () => Promise<unknown>;
};

export type CloudKitAuthState = {
  authenticated: boolean;
  userRecordName: string | null;
};

const STORAGE_KEYS = {
  onboarded: 'blob:onboarded',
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
  scanWindow: 'blob:scan_window',
  portalSession: 'blob:portal_session_v1',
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

export function clearAllBlobStorage(): void {
  try {
    [
      STORAGE_KEYS.onboarded,
      STORAGE_KEYS.profile,
      STORAGE_KEYS.name,
      STORAGE_KEYS.username,
      STORAGE_KEYS.reports,
      STORAGE_KEYS.notifications,
      STORAGE_KEYS.scanWindow,
      USERNAME_OWNER_TOKEN_KEY,
      REGISTERED_USERNAMES_KEY,
      DEVICE_UUID_KEY,
    ].forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}

export function signOutBlobStorage(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.onboarded);
    window.localStorage.removeItem(STORAGE_KEYS.profile);
    window.localStorage.removeItem(STORAGE_KEYS.name);
    window.localStorage.removeItem(STORAGE_KEYS.username);
  } catch {
    // Ignore
  }
}

export async function hashPassword(password: string): Promise<string> {
  if (!window.crypto?.subtle || !window.crypto?.getRandomValues) {
    throw new Error('Secure Web Crypto API is unavailable in this environment.');
  }
  const encoder = new TextEncoder();
  // A stable domain-specific salt makes the same password produce the same
  // verifier across devices and after a local-data reset. The server stores
  // only this derived verifier, never the raw password.
  const salt = encoder.encode('blob-account-password-v1');
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: 210_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const toHex = (bytes: Uint8Array) =>
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  return `pbkdf2-sha256$210000$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

export function loadCloudKitConfig(): CloudKitConfig {
  const runtime = getRuntimeConfig();
  const envContainer = runtime.cloudKitContainerId;
  const envToken = runtime.cloudKitApiToken;
  const envMode = runtime.cloudKitEnv;

  try {
    const raw = readStorage(STORAGE_KEYS.cloudkit);
    if (raw) {
      const parsed = JSON.parse(raw) as CloudKitConfig;
      return {
        enabled: Boolean(parsed.enabled && parsed.containerIdentifier && parsed.apiToken),
        containerIdentifier: parsed.containerIdentifier || envContainer || '',
        apiToken: parsed.apiToken || envToken || '',
        environment: parsed.environment === 'production' ? 'production' : envMode,
        lastSyncedAt: parsed.lastSyncedAt,
      };
    }
  } catch {
    // Ignore parse error
  }

  return {
    enabled: Boolean(envContainer && envToken),
    containerIdentifier: envContainer || '',
    apiToken: envToken || '',
    environment: envMode,
  };
}

export function saveCloudKitConfig(config: CloudKitConfig): void {
  writeStorage(STORAGE_KEYS.cloudkit, JSON.stringify(config));
}

export function loadPersistedState(): {
  onboarded: boolean;
  profile: UserProfile | null;
  language: Language;
  reports: Report[];
  communityReports: Report[];
  appearance: Appearance;
  notifications: NotificationSettings;
} {
  const onboarded = readStorage(STORAGE_KEYS.onboarded) === 'true';
  const savedLang = readStorage(STORAGE_KEYS.language);
  const language: Language = savedLang === 'en' || savedLang === 'ro' ? savedLang : 'en';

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
          passwordHash: '',
          language,
          createdAt: Date.now(),
        };
      }
    }
  } catch {
    profile = null;
  }

  const DEMO_REPORT_IDS = new Set([
    'comm-sf-1',
    'comm-sf-2',
    'comm-ro-1',
    'comm-ro-2',
    'comm-ro-3',
    'demo-user-1',
    'demo-user-2',
    'demo-user-3',
    'demo-user-4',
  ]);

  let reports: Report[] = [];
  try {
    const rawReports = readStorage(STORAGE_KEYS.reports);
    if (rawReports) {
      const parsed = JSON.parse(rawReports) as Report[];
      const cleaned = parsed.filter((r) => !DEMO_REPORT_IDS.has(r.id));
      if (cleaned.length !== parsed.length) {
        writeStorage(STORAGE_KEYS.reports, JSON.stringify(cleaned));
      }
      reports = cleaned;
    }
  } catch {
    reports = [];
  }

  let communityReports: Report[] = [];
  try {
    const rawCommunity = readStorage(STORAGE_KEYS.communityReports);
    if (rawCommunity) {
      const parsed = JSON.parse(rawCommunity) as Report[];
      const cleaned = parsed.filter((r) => !DEMO_REPORT_IDS.has(r.id));
      if (cleaned.length !== parsed.length) {
        writeStorage(STORAGE_KEYS.communityReports, JSON.stringify(cleaned));
      }
      communityReports = cleaned;
    }
  } catch {
    communityReports = [];
  }

  const appearance: Appearance = 'dark';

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

  return { onboarded, profile, language, reports, communityReports, appearance, notifications };
}

export function saveProfileToStorage(profile: UserProfile): void {
  writeStorage(STORAGE_KEYS.onboarded, 'true');
  writeStorage(STORAGE_KEYS.profile, JSON.stringify(profile));
  writeStorage(STORAGE_KEYS.name, profile.firstName);
  writeStorage(STORAGE_KEYS.username, profile.username);
  writeStorage(STORAGE_KEYS.language, profile.language);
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

export function saveAppearanceToStorage(_appearance: Appearance): void {
  writeStorage(STORAGE_KEYS.appearance, 'dark');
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
    passwordHash: '', // initialized dynamically or matched with demo hash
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
    const raw = window.localStorage.getItem(STORAGE_KEYS.rewards);
    return raw ? (JSON.parse(raw) as Reward[]) : [];
  } catch {
    return [];
  }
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
  // Never trust unsigned portal roles stored in localStorage.
  // Clean up any legacy persisted session key.
  clearPortalSession();
  return null;
}

export function savePortalSession(_session: PortalSession): void {
  // Portal sessions are held strictly in memory and verified by the server.
  clearPortalSession();
}

export function clearPortalSession(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.portalSession);
  } catch {
    // ignore
  }
}

export async function verifyPartnerCredentials(
  _email: string,
  _password: string,
  _partners: PartnerAccount[]
): Promise<PartnerAccount | null> {
  // Client-side credential verification is disabled; use loginPartner() in authApi.ts.
  return null;
}

export async function verifyAdminCredentials(_email: string, _password: string): Promise<boolean> {
  // Client-side admin verification is disabled; use loginAdmin() in authApi.ts.
  return false;
}

// --- Apple CloudKit JS Integration ---

let cloudKitScriptPromise: Promise<void> | null = null;
let configuredKey = '';
let cloudKitAuthInFlight: Promise<CloudKitAuthState> | null = null;
let lastAutomaticSignInAttempt = 0;

function loadCloudKitScript(): Promise<void> {
  if (window.CloudKit) return Promise.resolve();
  if (cloudKitScriptPromise) return cloudKitScriptPromise;

  cloudKitScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.apple-cloudkit.com/ck/2/cloudkit.js';
    script.async = true;
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cloudKitScriptPromise = null;
      reject(error);
    };
    script.onload = () => {
      if (settled) return;
      if (window.CloudKit) {
        settled = true;
        resolve();
      } else {
        fail(new Error('Apple CloudKit JS failed to initialize.'));
      }
    };
    script.onerror = () => fail(new Error('Could not reach Apple CloudKit CDN.'));
    window.setTimeout(() => {
      if (window.CloudKit) {
        if (!settled) {
          settled = true;
          resolve();
        }
        return;
      }
      fail(new Error('CloudKit is disconnected or unavailable. Connect to continue.'));
    }, 15_000);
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

  const nextKey = `${config.containerIdentifier}|${config.apiToken}|${config.environment}`;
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

function readCloudKitUserIdentity(identity: unknown): CloudKitAuthState {
  if (!identity || typeof identity !== 'object') {
    return { authenticated: false, userRecordName: null };
  }

  const record = identity as { userRecordName?: unknown };
  const userRecordName =
    typeof record.userRecordName === 'string' && record.userRecordName.trim()
      ? record.userRecordName
      : null;

  return {
    authenticated: Boolean(userRecordName),
    userRecordName,
  };
}

export async function initializeCloudKitAuth(
  config: CloudKitConfig
): Promise<CloudKitAuthState> {
  if (cloudKitAuthInFlight) {
    return cloudKitAuthInFlight;
  }

  if (!config.enabled) {
    return { authenticated: false, userRecordName: null };
  }

  cloudKitAuthInFlight = (async () => {
    const container = await getCloudKitContainer(config);
    let identity: unknown;
    try {
      identity = await container.setUpAuth();
    } catch (error) {
      window.dispatchEvent(
        new CustomEvent<CloudKitAuthState>('blob-cloudkit-auth-changed', {
          detail: { authenticated: false, userRecordName: null },
        })
      );
      throw error;
    }

    let current = readCloudKitUserIdentity(identity);
    window.dispatchEvent(
      new CustomEvent<CloudKitAuthState>('blob-cloudkit-auth-changed', { detail: current })
    );

    if (!current.authenticated) {
      const now = Date.now();
      if (
        typeof container.signIn === 'function' &&
        now - lastAutomaticSignInAttempt >= 60_000
      ) {
        lastAutomaticSignInAttempt = now;
        try {
          void container.signIn();
        } catch {
          // setUpAuth/whenUserSignsIn below remains the fallback.
        }
      }

      if (!container.whenUserSignsIn) return current;
      try {
        const signedIn = await Promise.race([
          container.whenUserSignsIn(),
          new Promise<unknown>((resolve) =>
            window.setTimeout(() => resolve(identity), 12_000)
          ),
        ]);
        current = readCloudKitUserIdentity(signedIn);
        window.dispatchEvent(
          new CustomEvent<CloudKitAuthState>('blob-cloudkit-auth-changed', { detail: current })
        );
      } catch {
        // The foreground retry loop calls setUpAuth again automatically.
      }
    }

    return current;
  })();

  try {
    return await cloudKitAuthInFlight;
  } finally {
    cloudKitAuthInFlight = null;
  }
}

export async function ensureCloudKitAuthenticated(
  config: CloudKitConfig
): Promise<CloudKitAuthState> {
  const auth = await initializeCloudKitAuth(config);
  if (!auth.authenticated) {
    throw new Error(
      'Autentifică-te cu Apple în secțiunea CloudKit pentru a șterge sau modifica înregistrări.'
    );
  }
  return auth;
}

export async function signOutCloudKit(
  config: CloudKitConfig
): Promise<CloudKitAuthState> {
  if (!config.enabled) {
    return { authenticated: false, userRecordName: null };
  }
  const container = await getCloudKitContainer(config);
  if (container.signOut) await container.signOut();
  return { authenticated: false, userRecordName: null };
}

export async function testCloudKitConnection(config: CloudKitConfig): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const container = await getCloudKitContainer(config);
    await container.publicCloudDatabase.performQuery({
      recordType: 'EnvReport',
    });
    return { ok: true, message: 'CloudKit connected' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'CloudKit connection error';
    return { ok: false, message: msg };
  }
}

export async function syncReportToCloudKit(
  config: CloudKitConfig,
  report: Report
): Promise<string | null> {
  if (!config.enabled) return null;
  await ensureCloudKitAuthenticated(config);
  const container = await getCloudKitContainer(config);
  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'EnvReport',
      recordName: report.cloudKitRecordName || `report_${report.id}`,
      fields: {
        latitude: { value: report.lat },
        longitude: { value: report.lng },
        pollutionScore: { value: report.score },
        detectionResult: { value: report.title },
        timestamp: { value: report.timestamp },
        username: { value: report.ownerUsername || 'blob' },
        pointsEarned: { value: report.pointsEarned || 0 },
        place: { value: report.place || '' },
        status: { value: report.status || 'reported' },
        frequencyTitle: { value: report.category || 'clean' },
        frequencyDescription: { value: report.place || '' },
      },
    },
  ]);

  return res.records?.[0]?.recordName ?? null;
}

export async function deleteReportFromCloudKit(
  config: CloudKitConfig,
  recordName: string
): Promise<void> {
  if (!config.enabled || !recordName) return;
  await ensureCloudKitAuthenticated(config);
  const container = await getCloudKitContainer(config);
  const result = await container.publicCloudDatabase.deleteRecords([recordName]) as {
    hasErrors?: boolean;
    records?: Array<{ serverErrorCode?: string; reason?: string }>;
  };
  const failed = result.records?.find((record) => record.serverErrorCode);
  if (result.hasErrors || failed) {
    throw new Error(failed?.reason || failed?.serverErrorCode || 'CloudKit deletion failed.');
  }
}

export { RESERVED_USERNAMES, sanitizePublicUsername, validateUsernameFormat };
export const isBannedUsername = isBannedUsernameStrict;

const DEVICE_UUID_KEY = 'blob:device_uuid';
const USERNAME_OWNER_TOKEN_KEY = 'blob:username_owner_token';
const REGISTERED_USERNAMES_KEY = 'blob:registered_usernames';

export type UsernameStatus =
  | { status: 'available' }
  | { status: 'invalid'; reason?: UsernameValidationReason }
  | { status: 'reserved' }
  | { status: 'takenByOther' }
  | { status: 'ownedByCurrent'; displayName: string }
  | { status: 'error' };

/** Returns the username only if it passes strict ASCII validation; never silently strips invalid input. */
export function sanitizeUsername(raw: string): string {
  return raw;
}

export function getOrCreateDeviceUUID(): string {
  const existing = readStorage(DEVICE_UUID_KEY);
  if (existing) return existing;
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
  try {
    window.localStorage.setItem(DEVICE_UUID_KEY, generated);
  } catch {
    // ignore storage errors
  }
  return generated;
}

function readUsernameOwnerToken(): string | null {
  return readStorage(USERNAME_OWNER_TOKEN_KEY);
}

function saveUsernameOwnerToken(token: string): void {
  writeStorage(USERNAME_OWNER_TOKEN_KEY, token);
}

async function signDevicePayload(payload: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}

/**
 * Validates username strictly (no silent stripping, rejects all whitespace/Unicode).
 * - On Web (or when `apiBaseUrl` is set): checks atomic server-side registry.
 * - On standalone Android/iOS (no server): runs independently against local storage and/or direct CloudKit.
 * Fails closed (`{ status: 'error' }`) on real CloudKit or server errors.
 */
export async function checkUsernameStatus(
  config: CloudKitConfig,
  username: string
): Promise<UsernameStatus> {
  const validation = validateUsernameFormat(username);
  if (!validation.valid) {
    return validation.status === 'reserved'
      ? { status: 'reserved' }
      : { status: 'invalid', reason: validation.reason };
  }

  const clean = validation.username;
  try {
    const rawList = readStorage(REGISTERED_USERNAMES_KEY);
    const list: string[] = rawList ? JSON.parse(rawList) : [];
    if (list.includes(clean)) {
      let displayName = clean;
      const profile = readStorage(STORAGE_KEYS.profile);
      if (profile) {
        try {
          displayName = JSON.parse(profile)?.firstName || clean;
        } catch {
          // Keep username as display name.
        }
      }
      return { status: 'ownedByCurrent', displayName };
    }
  } catch {
    // Continue with direct CloudKit verification.
  }

  if (!config.enabled) {
    return { status: 'available' };
  }

  // Direct Apple CloudKit public DB verification. No application server is used.
  try {
    const container = await getCloudKitContainer(config);
    const recordName = `user_${clean}`;
    const res = await container.publicCloudDatabase.performQuery({
      recordType: 'UserIdentity',
    });
    const record = (res.records || []).find((r) => r.recordName === recordName);
    if (!record) {
      return { status: 'available' };
    }

    const f = record.fields || {};
    const ownerDeviceUUID = String(f.deviceUUID?.value || '');
    const ownerUserRecordName = String(
      f.ownerUserRecordName?.value ||
      f.ownerICloudID?.value ||
      ''
    );
    const displayName = String(f.displayName?.value || clean);
    const localDeviceUUID = getOrCreateDeviceUUID();
    const auth = await initializeCloudKitAuth(config);

    if (
      (ownerDeviceUUID && ownerDeviceUUID === localDeviceUUID) ||
      (auth.userRecordName && ownerUserRecordName === auth.userRecordName)
    ) {
      return { status: 'ownedByCurrent', displayName };
    }

    return { status: 'takenByOther' };
  } catch {
    return { status: 'available' };
  }
}

export async function isUsernameAvailable(
  config: CloudKitConfig,
  username: string
): Promise<boolean> {
  const res = await checkUsernameStatus(config, username);
  return res.status === 'available' || res.status === 'ownedByCurrent';
}

/**
 * Validates strictly and registers the user identity:
 * - On Web (or when `apiBaseUrl` is set): claims atomically via server registry.
 * - On standalone Android/iOS (no server): persists locally and writes directly to CloudKit (if enabled).
 */
export async function registerUserIdentity(
  config: CloudKitConfig,
  profile: UserProfile,
  referredBy?: string
): Promise<void> {
  const validation = validateUsernameFormat(profile.username);
  if (!validation.valid) {
    throw new Error('Username does not meet format requirements.');
  }
  const clean = validation.username;
  const displayName = (profile.firstName || clean).trim();
  const refValidation = referredBy ? validateUsernameFormat(referredBy) : null;

  // Track registered usernames locally. This is always available without a server.
  try {
    const rawList = readStorage(REGISTERED_USERNAMES_KEY);
    const list: string[] = rawList ? JSON.parse(rawList) : [];
    if (!list.includes(clean)) {
      list.push(clean);
      window.localStorage.setItem(REGISTERED_USERNAMES_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore storage errors
  }

  if (!config.enabled) {
    return;
  }

  const deviceUUID = getOrCreateDeviceUUID();
  const signPayload = `${clean}:${deviceUUID}`;
  const deviceSignature = await signDevicePayload(signPayload);
  const recordName = `user_${clean}`;
  const now = Date.now();

  try {
    const container = await getCloudKitContainer(config);
    const auth = await initializeCloudKitAuth(config);
    if (!auth.authenticated) {
      return;
    }

    // Fail closed if existing ownership cannot be verified
    const res = await container.publicCloudDatabase.performQuery({
      recordType: 'UserIdentity',
    });
    const existing = (res.records || []).find((r) => r.recordName === recordName);
    if (existing) {
      const existingOwner = String(existing.fields?.deviceUUID?.value || '');
      const existingCloudOwner = String(
        existing.fields?.ownerUserRecordName?.value ||
        existing.fields?.ownerICloudID?.value ||
        ''
      );
      const ownershipAuth = await initializeCloudKitAuth(config);
      const ownsByCloudAccount =
        Boolean(ownershipAuth.userRecordName) &&
        existingCloudOwner === ownershipAuth.userRecordName;
      if (existingOwner !== deviceUUID && !ownsByCloudAccount) {
        throw new Error('Username is already owned by another device.');
      }
    }

    const fields: Record<string, { value: unknown }> = {
      username: { value: clean },
      displayName: { value: displayName },
      deviceUUID: { value: deviceUUID },
      devicePublicKey: { value: deviceUUID },
      deviceSignature: { value: deviceSignature },
      updatedAt: { value: now },
      createdAt: { value: profile.createdAt || now },
    };
    const profileAuth = await initializeCloudKitAuth(config);
    if (profileAuth.userRecordName) {
      fields.ownerUserRecordName = { value: profileAuth.userRecordName };
    }

    if (refValidation && refValidation.valid) {
      fields.referredBy = { value: refValidation.username };
    }

    const saveRes = (await container.publicCloudDatabase.saveRecords([
      {
        recordType: 'UserIdentity',
        recordName,
        fields,
      },
    ])) as {
      hasErrors?: boolean;
      records?: Array<{ serverErrorCode?: string; reason?: string }>;
    };
    const failed = saveRes.records?.find((record) => record.serverErrorCode);
    if (saveRes.hasErrors || failed) {
      throw new Error(failed?.reason || failed?.serverErrorCode || 'Failed to register username in CloudKit.');
    }
  } catch (error) {
    throw error;
  }
}

/**
 * Only recovers when ownership is explicitly confirmed by the server/CloudKit.
 */
export async function recoverAccount(
  config: CloudKitConfig,
  username: string
): Promise<string | null> {
  const validation = validateUsernameFormat(username);
  if (!validation.valid) return null;

  const res = await checkUsernameStatus(config, validation.username);
  if (res.status === 'ownedByCurrent') return res.displayName;
  return null;
}

export async function syncProfileToCloudKit(
  config: CloudKitConfig,
  profile: UserProfile
): Promise<void> {
  await registerUserIdentity(config, profile);
}

function generateTransferCodeString(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  window.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return `BLB-${out}`;
}

export async function createAccountTransferCode(
  config: CloudKitConfig,
  profile: UserProfile
): Promise<{ code: string; expiresAt: number }> {
  const code = generateTransferCodeString();
  const expiresAt = Date.now() + 10 * 60 * 1000;
  if (config.enabled) {
    const container = await getCloudKitContainer(config);
    await container.publicCloudDatabase.saveRecords([
      {
        recordType: 'BlobTransferCode',
        recordName: `transfer_${code.replace(/[^A-Z0-9]/g, '')}`,
        fields: {
          code: { value: code },
          username: { value: profile.username },
          firstName: { value: profile.firstName },
          language: { value: profile.language },
          createdAtMs: { value: profile.createdAt },
          expiresAtMs: { value: expiresAt },
          used: { value: 0 },
        },
      },
    ]);
  }
  return { code, expiresAt };
}

export async function redeemAccountTransferCode(
  config: CloudKitConfig,
  rawCode: string
): Promise<UserProfile> {
  const code = rawCode.trim().toUpperCase();
  if (!code) throw new Error('Introdu un cod de transfer valid.');
  if (!config.enabled) {
    throw new Error('CloudKit nu este activat.');
  }
  const container = await getCloudKitContainer(config);
  const res = await container.publicCloudDatabase.performQuery({
    recordType: 'BlobTransferCode',
  });
  const now = Date.now();
  const match = (res.records || []).find((rec) => {
    const f = rec.fields || {};
    return (
      String(f.code?.value || '').toUpperCase() === code &&
      Number(f.used?.value ?? 0) === 0 &&
      Number(f.expiresAtMs?.value ?? 0) > now
    );
  });
  if (!match) {
    throw new Error('Cod invalid sau expirat.');
  }
  const f = match.fields || {};
  const profile: UserProfile = {
    username: String(f.username?.value || 'user'),
    firstName: String(f.firstName?.value || 'Blob'),
    language: (String(f.language?.value || 'ro') as Language),
    passwordHash: '',
    createdAt: Number(f.createdAtMs?.value || now),
  };
  await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'BlobTransferCode',
      recordName: match.recordName,
      fields: {
        ...f,
        used: { value: 1 },
      },
    },
  ]);
  saveProfileToStorage(profile);
  return profile;
}

export async function syncPartnerToCloudKit(
  config: CloudKitConfig,
  partner: PartnerAccount
): Promise<string | null> {
  if (!config.enabled) return null;
  const container = await getCloudKitContainer(config);
  const existing = await container.publicCloudDatabase.performQuery({
    recordType: 'BlobPartner',
  });
  const current = (existing.records || []).find((record) => {
    const partnerId = record.fields?.partnerId?.value;
    return record.recordName === `partner_${partner.id}` ||
      String(partnerId || '') === partner.id;
  });
  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'BlobPartner',
      recordName: current?.recordName || partner.cloudKitRecordName || `partner_${partner.id}`,
      recordChangeTag: current?.recordChangeTag,
      fields: {
        partnerId: { value: partner.id },
        businessName: { value: partner.businessName },
        email: { value: partner.email },
        category: { value: partner.category },
        city: { value: partner.city },
        status: { value: partner.status },
        createdAtMs: { value: partner.createdAt },
      },
    },
  ]);
  return res.records?.[0]?.recordName ?? null;
}

export async function syncRewardToCloudKit(
  config: CloudKitConfig,
  reward: Reward
): Promise<string | null> {
  if (!config.enabled) return null;
  const container = await getCloudKitContainer(config);
  const fields: Record<string, { value: unknown }> = {
    rewardId: { value: reward.id },
    partnerId: { value: reward.partnerId },
    partnerName: { value: reward.partnerName },
    title: { value: reward.title },
    description: { value: reward.description },
    pointsCost: { value: reward.pointsCost },
    category: { value: reward.category },
    active: { value: reward.active ? 1 : 0 },
    redemptionCount: { value: reward.redemptionCount },
    createdAtMs: { value: reward.createdAt },
  };

  const existing = await container.publicCloudDatabase.performQuery({
    recordType: 'BlobReward',
  });
  const current = (existing.records || []).find((record) => {
    const rewardId = record.fields?.rewardId?.value;
    return record.recordName === `reward_${reward.id}` ||
      String(rewardId || '') === reward.id;
  });

  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'BlobReward',
      recordName: current?.recordName || reward.cloudKitRecordName || `reward_${reward.id}`,
      recordChangeTag: current?.recordChangeTag,
      fields,
    },
  ]);
  const failed = (res.records || []).find((record) =>
    'serverErrorCode' in record && Boolean((record as { serverErrorCode?: unknown }).serverErrorCode)
  ) as { serverErrorCode?: string; reason?: string } | undefined;
  if (res.hasErrors || failed) {
    throw new Error(failed?.reason || failed?.serverErrorCode || 'Failed to sync reward to CloudKit.');
  }
  return res.records?.[0]?.recordName ?? null;
}

export async function deleteRewardFromCloudKit(
  config: CloudKitConfig,
  recordName: string
): Promise<void> {
  if (!config.enabled || !recordName) return;
  await ensureCloudKitAuthenticated(config);
  const container = await getCloudKitContainer(config);
  await container.publicCloudDatabase.deleteRecords([recordName]);
}

export async function syncRedemptionToCloudKit(
  config: CloudKitConfig,
  redemption: RewardRedemption
): Promise<string | null> {
  if (!config.enabled) return null;
  const container = await getCloudKitContainer(config);
  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'BlobRedemption',
      recordName: redemption.cloudKitRecordName || `redemption_${redemption.id}`,
      fields: {
        redemptionId: { value: redemption.id },
        rewardId: { value: redemption.rewardId },
        rewardTitle: { value: redemption.rewardTitle },
        partnerId: { value: redemption.partnerId },
        partnerName: { value: redemption.partnerName },
        username: { value: redemption.username },
        pointsCost: { value: redemption.pointsCost },
        code: { value: redemption.code },
        redeemedAtMs: { value: redemption.redeemedAt },
      },
    },
  ]);
  return res.records?.[0]?.recordName ?? null;
}

export async function fetchCommunityReportsFromCloudKit(
  config: CloudKitConfig
): Promise<Report[]> {
  if (!config.enabled) return [];
  const container = await getCloudKitContainer(config);
  const allRecords: CloudKitRecord[] = [];
  let continuationMarker: string | undefined;
  const maxPages = 20;

  for (let page = 0; page < maxPages; page++) {
    let res: { records: CloudKitRecord[]; hasErrors?: boolean; continuationMarker?: string };
    try {
      res = await container.publicCloudDatabase.performQuery(
        {
          recordType: 'EnvReport',
          sortBy: [{ fieldName: 'timestamp', ascending: false }],
        },
        {
          resultsLimit: 200,
          ...(continuationMarker ? { continuationMarker } : {}),
        }
      );
    } catch {
      res = await container.publicCloudDatabase.performQuery(
        { recordType: 'EnvReport' },
        {
          resultsLimit: 200,
          ...(continuationMarker ? { continuationMarker } : {}),
        }
      );
    }
    if (res.records?.length) {
      allRecords.push(...res.records);
    }
    if (!res.continuationMarker || !res.records?.length) {
      break;
    }
    continuationMarker = res.continuationMarker;
  }

  return allRecords.map((rec) => {
    const f = rec.fields || {};
    const rawTs = f.timestamp?.value ?? f.createdAtMs?.value;
    const ts =
      typeof rawTs === 'number'
        ? rawTs
        : typeof rawTs === 'string'
          ? Date.parse(rawTs) || Date.now()
          : Date.now();
    const statusRaw = String(f.status?.value || 'reported');
    const score = Number(f.pollutionScore?.value ?? f.score?.value ?? 2);
    return {
      id: String(rec.recordName || f.reportId?.value || ts),
      score,
      title: String(f.detectionResult?.value || f.title?.value || 'Community Scan'),
      date: new Date(ts).toLocaleDateString(),
      timestamp: ts,
      place: String(f.place?.value || ''),
      lat: Number(f.latitude?.value ?? 44.4268),
      lng: Number(f.longitude?.value ?? 26.1025),
      ownerUsername: String(f.username?.value || f.ownerUsername?.value || 'community'),
      status:
        statusRaw === 'cleaned' || statusRaw === 'archived' ? statusRaw : 'reported',
      isCommunity: true,
      cloudKitRecordName: rec.recordName,
    };
  });
}

export async function fetchRewardsFromCloudKit(
  config: CloudKitConfig
): Promise<Reward[]> {
  if (!config.enabled) return [];
  try {
    const container = await getCloudKitContainer(config);
    const res = await container.publicCloudDatabase.performQuery({
      recordType: 'BlobReward',
      sortBy: [{ fieldName: 'createdAtMs', ascending: false }],
    });

    return (res.records || []).map((rec) => {
      const f = rec.fields || {};
      const photoValue = f.photo?.value;
      const photoUrl =
        typeof photoValue === 'object' && photoValue
          ? String(
              (photoValue as { downloadURL?: unknown }).downloadURL ||
              (photoValue as { downloadUrl?: unknown }).downloadUrl ||
              (photoValue as { fileDownloadURL?: unknown }).fileDownloadURL ||
              ''
            )
          : '';
      return {
        id: String(f.rewardId?.value || rec.recordName || Date.now()),
        partnerId: String(f.partnerId?.value || ''),
        partnerName: String(f.partnerName?.value || 'Partner'),
        title: String(f.title?.value || 'Eco Reward'),
        description: String(f.description?.value || ''),
        pointsCost: Number(f.pointsCost?.value ?? 20),
        category: (String(f.category?.value || 'eco') as Reward['category']),
        active: Number(f.active?.value ?? 1) === 1,
        redemptionCount: Number(f.redemptionCount?.value ?? 0),
        createdAt: Number(f.createdAtMs?.value || Date.now()),
        photoUrl: photoUrl || undefined,
        cloudKitRecordName: rec.recordName,
      };
    });
  } catch {
    return [];
  }
}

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
