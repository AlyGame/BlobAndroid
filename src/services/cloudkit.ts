import type {
  Appearance,
  CloudKitConfig,
  Language,
  NotificationSettings,
  Report,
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
  appearance: 'blob:appearance',
  notifications: 'blob:notifications_v2',
  cloudkit: 'blob:cloudkit_config',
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
    Object.values(STORAGE_KEYS).forEach((k) => window.localStorage.removeItem(k));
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
  const envContainer = import.meta.env.VITE_CLOUDKIT_CONTAINER_ID as string | undefined;
  const envToken = import.meta.env.VITE_CLOUDKIT_API_TOKEN as string | undefined;

  try {
    const raw = readStorage(STORAGE_KEYS.cloudkit);
    if (raw) {
      const parsed = JSON.parse(raw) as CloudKitConfig;
      return {
        enabled: Boolean(parsed.enabled && parsed.containerIdentifier && parsed.apiToken),
        containerIdentifier: parsed.containerIdentifier || envContainer || '',
        apiToken: parsed.apiToken || envToken || '',
        environment: parsed.environment === 'production' ? 'production' : 'development',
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
    environment: 'development',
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

  return { onboarded, profile, language, reports, appearance, notifications };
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

export function saveLanguageToStorage(language: Language): void {
  writeStorage(STORAGE_KEYS.language, language);
}

export function saveAppearanceToStorage(appearance: Appearance): void {
  writeStorage(STORAGE_KEYS.appearance, appearance);
}

export function saveNotificationsToStorage(settings: NotificationSettings): void {
  writeStorage(STORAGE_KEYS.notifications, JSON.stringify(settings));
}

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
        ownerUsername: { value: report.ownerUsername || 'blob' },
        createdAtMs: { value: report.timestamp },
      },
    },
  ]);

  return res.records?.[0]?.recordName ?? null;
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
      isCommunity: true,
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
    ownerUsername: 'elena_m',
    isCommunity: true,
  },
  {
    id: 'comm-sf-2',
    score: 3,
    title: 'Yerba Buena Gardens',
    date: '13.09.2026',
    timestamp: 1789328000000,
    place: '37.784, -122.402',
    lat: 37.7848,
    lng: -122.4026,
    category: 'clean',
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
    ownerUsername: 'mara_eco',
    isCommunity: true,
  },
  {
    id: 'comm-ro-2',
    score: 5,
    title: 'Piața Unirii',
    date: '12.09.2026',
    timestamp: 1789242000000,
    place: '44.427, 26.102',
    lat: 44.4268,
    lng: 26.1025,
    category: 'recyclable',
    ownerUsername: 'radu_p',
    isCommunity: true,
  },
  {
    id: 'comm-ro-3',
    score: 2,
    title: 'Parcul Cișmigiu',
    date: '11.09.2026',
    timestamp: 1789162000000,
    place: '44.436, 26.091',
    lat: 44.4362,
    lng: 26.0911,
    category: 'clean',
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
      ownerUsername: owner,
    },
  ];
}

