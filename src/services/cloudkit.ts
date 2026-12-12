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
};

type CloudKitDatabase = {
  saveRecords: (records: CloudKitRecord[]) => Promise<{ records: CloudKitRecord[]; hasErrors?: boolean }>;
  performQuery: (query: {
    recordType: string;
    sortBy?: Array<{ fieldName: string; ascending?: boolean }>;
  }) => Promise<{ records: CloudKitRecord[]; hasErrors?: boolean }>;
  deleteRecords: (recordNames: string[]) => Promise<unknown>;
};

type CloudKitContainer = {
  publicCloudDatabase: CloudKitDatabase;
  privateCloudDatabase: CloudKitDatabase;
  setUpAuth: () => Promise<unknown>;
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
          passwordHash: '',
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
      : 'automatic';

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
  try {
    window.localStorage.removeItem(STORAGE_KEYS.portalSession);
  } catch {
    // ignore
  }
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
  // Seeded demo partner fallback password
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

// --- Apple CloudKit JS Integration ---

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
        reject(new Error('Apple CloudKit JS failed to initialize.'));
      }
    };
    script.onerror = () => reject(new Error('Could not reach Apple CloudKit CDN.'));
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

export async function testCloudKitConnection(config: CloudKitConfig): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const container = await getCloudKitContainer(config);
    await container.publicCloudDatabase.performQuery({
      recordType: 'EcoReport',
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
  const container = await getCloudKitContainer(config);
  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'EcoReport',
      recordName: report.cloudKitRecordName || `report_${report.id}`,
      fields: {
        reportId: { value: report.id },
        score: { value: report.score },
        title: { value: report.title },
        place: { value: report.place },
        latitude: { value: report.lat },
        longitude: { value: report.lng },
        category: { value: report.category || 'clean' },
        status: { value: report.status || 'reported' },
        ownerUsername: { value: report.ownerUsername || 'blob' },
        createdAtMs: { value: report.timestamp },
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
  const container = await getCloudKitContainer(config);
  await container.publicCloudDatabase.deleteRecords([recordName]);
}

export async function syncProfileToCloudKit(
  config: CloudKitConfig,
  profile: UserProfile
): Promise<void> {
  if (!config.enabled) return;
  const container = await getCloudKitContainer(config);
  await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'BlobUser',
      recordName: `user_${profile.username}`,
      fields: {
        firstName: { value: profile.firstName },
        username: { value: profile.username },
        language: { value: profile.language },
        createdAtMs: { value: profile.createdAt },
      },
    },
  ]);
}

export async function syncPartnerToCloudKit(
  config: CloudKitConfig,
  partner: PartnerAccount
): Promise<string | null> {
  if (!config.enabled) return null;
  const container = await getCloudKitContainer(config);
  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'BlobPartner',
      recordName: partner.cloudKitRecordName || `partner_${partner.id}`,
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
  const res = await container.publicCloudDatabase.saveRecords([
    {
      recordType: 'BlobReward',
      recordName: reward.cloudKitRecordName || `reward_${reward.id}`,
      fields: {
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
      },
    },
  ]);
  return res.records?.[0]?.recordName ?? null;
}

export async function deleteRewardFromCloudKit(
  config: CloudKitConfig,
  recordName: string
): Promise<void> {
  if (!config.enabled || !recordName) return;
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
  const res = await container.publicCloudDatabase.performQuery({
    recordType: 'EcoReport',
    sortBy: [{ fieldName: 'createdAtMs', ascending: false }],
  });

  return (res.records || []).map((rec) => {
    const f = rec.fields || {};
    const ts = Number(f.createdAtMs?.value || Date.now());
    const statusRaw = String(f.status?.value || 'reported');
    return {
      id: String(f.reportId?.value || rec.recordName || ts),
      score: Number(f.score?.value ?? 2),
      title: String(f.title?.value || 'Community Scan'),
      date: new Date(ts).toLocaleDateString(),
      timestamp: ts,
      place: String(f.place?.value || 'CloudKit'),
      lat: Number(f.latitude?.value ?? 44.4268),
      lng: Number(f.longitude?.value ?? 26.1025),
      ownerUsername: String(f.ownerUsername?.value || 'community'),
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
  const container = await getCloudKitContainer(config);
  const res = await container.publicCloudDatabase.performQuery({
    recordType: 'BlobReward',
    sortBy: [{ fieldName: 'createdAtMs', ascending: false }],
  });

  return (res.records || []).map((rec) => {
    const f = rec.fields || {};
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
      cloudKitRecordName: rec.recordName,
    };
  });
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
