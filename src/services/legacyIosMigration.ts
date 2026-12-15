import { registerPlugin } from '@capacitor/core';
import type { Appearance, Language, Report, UserProfile } from '../types';
import { getAppPlatform, isNativeCapacitor } from '../utils/platform';
import { sanitizeImageUrl } from '../utils/image';
import {
  readStorage,
  sanitizeUsername,
  saveAppearanceToStorage,
  saveBonusPoints,
  saveLanguageToStorage,
  saveProfileToStorage,
  saveReportsToStorage,
  setAuthenticatedInStorage,
  writeStorage,
} from './cloudkit';

const LEGACY_MIGRATION_DONE_KEY = 'blob:legacy_ios_migrated_v1';

interface LegacyIosReportRaw {
  id: string;
  latitude: number;
  longitude: number;
  pollutionScore: number;
  detectionResult: string;
  timestamp: number;
  username: string;
  pointsEarned: number;
  frequencyTitle: string;
  frequencyDescription: string;
}

interface LegacyIosStateResult {
  found: boolean;
  username?: string;
  firstName?: string;
  points?: number;
  language?: string;
  theme?: string;
  deviceUUID?: string;
  avatarDataUrl?: string;
  reports?: LegacyIosReportRaw[];
}

interface LegacyBlobMigrationPlugin {
  readLegacyState(): Promise<LegacyIosStateResult>;
}

const LegacyBlobMigration = registerPlugin<LegacyBlobMigrationPlugin>('LegacyBlobMigration');

export type MigratedLegacyIosPayload = {
  username: string;
  firstName: string;
  points: number;
  bonusPoints: number;
  reports: Report[];
  language?: Language;
  appearance?: Appearance;
  avatarDataUrl?: string;
  deviceUUID?: string;
};

function mapLegacyScoreToTenScale(rawScore: number): number {
  if (!Number.isFinite(rawScore) || rawScore <= 0) return 1;
  if (rawScore > 10) {
    return Math.max(1, Math.min(10, Math.round(rawScore / 10)));
  }
  return Math.max(1, Math.min(10, Math.round(rawScore)));
}

function mapLegacyTheme(rawTheme?: string): Appearance | undefined {
  if (rawTheme === 'light' || rawTheme === 'dark') return rawTheme;
  if (rawTheme === 'system' || rawTheme === 'automatic') return 'automatic';
  return undefined;
}

export async function migrateLegacyBlobIOSIfNeeded(): Promise<MigratedLegacyIosPayload | null> {
  if (typeof window === 'undefined') return null;
  if (!isNativeCapacitor() || getAppPlatform() !== 'ios') return null;

  // Never re-run once completed or overwrite an existing new-app account
  if (readStorage(LEGACY_MIGRATION_DONE_KEY) === '1') return null;
  const existingUsername = sanitizeUsername(readStorage('blob:username') || '');
  const alreadyOnboarded = readStorage('blob:onboarded') === 'true';
  if (alreadyOnboarded && existingUsername) {
    writeStorage(LEGACY_MIGRATION_DONE_KEY, '1');
    return null;
  }

  try {
    const legacy = await LegacyBlobMigration.readLegacyState();
    if (!legacy?.found) {
      writeStorage(LEGACY_MIGRATION_DONE_KEY, '1');
      return null;
    }

    const cleanUsername = sanitizeUsername(legacy.username || '');
    if (!cleanUsername || cleanUsername.length < 3) {
      writeStorage(LEGACY_MIGRATION_DONE_KEY, '1');
      return null;
    }

    const displayName = (legacy.firstName || '').trim() || cleanUsername;
    const legacyPoints = Math.max(0, Math.round(Number(legacy.points ?? 0) || 0));
    const language: Language = legacy.language === 'en' ? 'en' : 'ro';
    const appearance = mapLegacyTheme(legacy.theme);
    const safeAvatar = legacy.avatarDataUrl ? sanitizeImageUrl(legacy.avatarDataUrl) : undefined;

    if (legacy.deviceUUID && legacy.deviceUUID.trim()) {
      writeStorage('blob:device_uuid', legacy.deviceUUID.trim());
    }

    const mappedReports: Report[] = Array.isArray(legacy.reports)
      ? legacy.reports.map((r, index) => {
          const ts = Number.isFinite(r.timestamp) && r.timestamp > 0 ? r.timestamp : Date.now();
          const d = new Date(ts);
          return {
            id: r.id || `legacy-ios-${ts}-${index}`,
            score: mapLegacyScoreToTenScale(r.pollutionScore),
            title: (r.detectionResult || '').trim() || (language === 'en' ? 'Scan' : 'Scanare'),
            date: d.toLocaleDateString(language === 'ro' ? 'ro-RO' : 'en-US', {
              day: '2-digit',
              month: 'short',
            }),
            timestamp: ts,
            place: `${Number(r.latitude || 0).toFixed(3)}, ${Number(r.longitude || 0).toFixed(3)}`,
            lat: Number(r.latitude || 0),
            lng: Number(r.longitude || 0),
            ownerUsername: cleanUsername,
            pointsEarned: Math.max(0, Math.round(Number(r.pointsEarned || 0))),
            detectionResult: r.detectionResult || undefined,
            frequencyTitle: r.frequencyTitle || undefined,
            frequencyDescription: r.frequencyDescription || undefined,
          };
        })
      : [];

    const scanPts = mappedReports.reduce((sum, r) => sum + (r.pointsEarned ?? 0), 0);
    const bonusPoints = Math.max(0, legacyPoints - scanPts);

    const profile: UserProfile = {
      firstName: displayName,
      username: cleanUsername,
      avatarDataUrl: safeAvatar,
      language,
      bonusPoints,
      deviceUUID: legacy.deviceUUID?.trim() || undefined,
      createdAt: Date.now(),
    };

    saveProfileToStorage(profile);
    saveReportsToStorage(mappedReports);
    saveBonusPoints(bonusPoints);
    saveLanguageToStorage(language);
    if (appearance) {
      saveAppearanceToStorage(appearance);
    }
    setAuthenticatedInStorage(true);
    writeStorage(LEGACY_MIGRATION_DONE_KEY, '1');

    return {
      username: cleanUsername,
      firstName: displayName,
      points: legacyPoints,
      bonusPoints,
      reports: mappedReports,
      language,
      appearance,
      avatarDataUrl: safeAvatar,
      deviceUUID: legacy.deviceUUID?.trim() || undefined,
    };
  } catch {
    return null;
  }
}
