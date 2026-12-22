import type { Language, Report } from '../types';

export type DetectionItem = {
  label: string;
  confidence: number;
  box: number[];
};

export type ZoneScanEvaluation = {
  /** True when the spot (<= 70m) or surrounding zone (<= 300m, > 20 reports) is already reported/polluted. */
  alreadyReported: boolean;
  /** True when the user exceeded the anti-spam limit (max 3 reports in 4 minutes). */
  rateLimited: boolean;
  /** Seconds remaining before the user can submit another report (when rateLimited). */
  retryAfterSeconds: number;
  /** Reason the scan was blocked or adjusted. */
  reason: 'rate_limit' | 'same_spot' | 'saturated_zone' | 'no_waste' | 'new_user_motivation' | null;
  /** True when 1–2 motivation pts were granted once for a new user in an already-reported zone. */
  isMotivationBonus: boolean;
  /** Dynamic strict points earned (0 when blocked). */
  points: number;
  /** Number of active reports within 300m. */
  nearbyCount: number;
  /** Number of active reports within 70m. */
  sameSpotCount: number;
  /** Average pollution score (1–10) of active reports within 500m, or null if none. */
  nearbyAvgPollution: number | null;
  /** Current area eco score (0–10, 10 = clean). */
  areaEcoScore: number;
  /** Whether the user is allowed to save this report. */
  canSave: boolean;
  /** Localized title for feedback/UI. */
  title: string;
  /** Localized description for feedback/UI. */
  description: string;
};

export const SATURATED_ZONE_REPORT_THRESHOLD = 20; // Must be > 20 reports in 300m
export const SAME_SPOT_RADIUS_METERS = 70.0;
export const NEARBY_ZONE_RADIUS_METERS = 300.0;
export const ECO_SCORE_RADIUS_METERS = 500.0;
export const MAX_REPORTS_PER_WINDOW = 3;
export const RATE_LIMIT_WINDOW_MS = 4 * 60 * 1000; // 4 minutes

/**
 * Haversine distance in meters between two WGS84 coordinates.
 */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Checks whether the current user exceeded the anti-spam limit:
 * max 3 reports within a rolling 4-minute window.
 */
export function checkUserRateLimit(
  userReports: Report[],
  nowMs: number = Date.now()
): { limited: boolean; retryAfterSeconds: number; recentCount: number } {
  const windowStart = nowMs - RATE_LIMIT_WINDOW_MS;
  const recent = userReports
    .map((r) => r.timestamp)
    .filter((ts) => Number.isFinite(ts) && ts >= windowStart)
    .sort((a, b) => a - b);

  if (recent.length >= MAX_REPORTS_PER_WINDOW) {
    const oldest = recent[0];
    const retryMs = Math.max(0, oldest + RATE_LIMIT_WINDOW_MS - nowMs);
    return {
      limited: true,
      retryAfterSeconds: Math.ceil(retryMs / 1000),
      recentCount: recent.length,
    };
  }

  return {
    limited: false,
    retryAfterSeconds: 0,
    recentCount: recent.length,
  };
}

/**
 * Evaluates a scan against existing active reports in the area with strict anti-spam rules.
 * Ported from BlobIOS/blob/ContentView.swift and updated for:
 * - Saturated zone threshold: > 20 active reports within 300m
 * - Anti-spam: max 3 reports per user within 4 minutes
 * - Stricter points allocation (requires valid waste detections >= 0.30 confidence)
 * - One-time 1–2 pt motivation bonus for brand-new users even in an already-reported zone
 */
export function evaluateZoneScan(params: {
  lat: number;
  lng: number;
  detections?: DetectionItem[];
  reports: Report[];
  userReports?: Report[];
  hasUsedMotivationBonus?: boolean;
  language: Language;
  nowMs?: number;
}): ZoneScanEvaluation {
  const {
    lat,
    lng,
    detections = [],
    reports,
    userReports = [],
    hasUsedMotivationBonus = false,
    language,
    nowMs = Date.now(),
  } = params;
  const en = language === 'en';

  const activeReports = reports.filter((r) => r.status !== 'archived' && r.status !== 'cleaned');

  const sameSpotReports = activeReports.filter(
    (r) => distanceMeters(lat, lng, r.lat, r.lng) <= SAME_SPOT_RADIUS_METERS
  );
  const nearbyReports = activeReports.filter(
    (r) => distanceMeters(lat, lng, r.lat, r.lng) <= NEARBY_ZONE_RADIUS_METERS
  );
  const ecoReports = activeReports.filter(
    (r) => distanceMeters(lat, lng, r.lat, r.lng) <= ECO_SCORE_RADIUS_METERS
  );

  const nearbyCount = nearbyReports.length;
  const sameSpotCount = sameSpotReports.length;

  const nearbyAvgPollution =
    ecoReports.length > 0
      ? ecoReports.reduce((sum, r) => sum + r.score, 0) / ecoReports.length
      : null;

  const areaEcoScore =
    nearbyAvgPollution === null
      ? 10.0
      : Math.max(0, Math.min(10, 10 - nearbyAvgPollution));

  // Filter out low-confidence noise for strict scoring
  const solidDetections = detections.filter((d) => d.confidence >= 0.30);

  // 1. Anti-spam rate limit: max 3 reports per 4 minutes per user
  const rateCheck = checkUserRateLimit(userReports, nowMs);
  if (rateCheck.limited) {
    const mins = Math.floor(rateCheck.retryAfterSeconds / 60);
    const secs = rateCheck.retryAfterSeconds % 60;
    const waitText = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
    return {
      alreadyReported: false,
      rateLimited: true,
      retryAfterSeconds: rateCheck.retryAfterSeconds,
      reason: 'rate_limit',
      isMotivationBonus: false,
      points: 0,
      nearbyCount,
      sameSpotCount,
      nearbyAvgPollution,
      areaEcoScore,
      canSave: false,
      title: en ? 'Slow down (anti-spam)' : 'Prea multe rapoarte (anti-spam)',
      description: en
        ? `Limit: max 3 reports every 4 minutes. Try again in ${waitText}.`
        : `Limită: maxim 3 rapoarte la 4 minute. Încearcă din nou în ${waitText}.`,
    };
  }

  const isAlreadyReported = sameSpotCount > 0 || nearbyCount > SATURATED_ZONE_REPORT_THRESHOLD;
  const isNewUserEligibleForMotivation = !hasUsedMotivationBonus && userReports.length < 2;

  // 2. Same spot (<= 70m) or saturated zone (> 20 reports within 300m)
  if (isAlreadyReported) {
    if (isNewUserEligibleForMotivation) {
      const motivationPts = solidDetections.length > 0 ? 2 : 1;
      return {
        alreadyReported: true,
        rateLimited: false,
        retryAfterSeconds: 0,
        reason: 'new_user_motivation',
        isMotivationBonus: true,
        points: motivationPts,
        nearbyCount,
        sameSpotCount,
        nearbyAvgPollution,
        areaEcoScore,
        canSave: true,
        title: en ? 'Welcome bonus (already reported)' : 'Bonus de început (zonă raportată)',
        description: en
          ? `+${motivationPts} pts one-time motivation bonus. Next time, scan a new area.`
          : `+${motivationPts} pct bonus unic de motivare. Data viitoare scanează o zonă nouă.`,
      };
    }

    return {
      alreadyReported: true,
      rateLimited: false,
      retryAfterSeconds: 0,
      reason: sameSpotCount > 0 ? 'same_spot' : 'saturated_zone',
      isMotivationBonus: false,
      points: 0,
      nearbyCount,
      sameSpotCount,
      nearbyAvgPollution,
      areaEcoScore,
      canSave: false,
      title: en ? 'Area already reported' : 'Zonă deja raportată',
      description:
        sameSpotCount > 0
          ? en
            ? '0 pts: This exact spot has already been reported.'
            : '0 pct: Acest loc a fost deja raportat anterior.'
          : en
            ? `0 pts: Over ${SATURATED_ZONE_REPORT_THRESHOLD} reports already exist in this area.`
            : `0 pct: Există deja peste ${SATURATED_ZONE_REPORT_THRESHOLD} rapoarte în această zonă.`,
    };
  }

  // 3. No valid waste detected -> strict 0 pts (except one-time 1 pt motivation for new users)
  if (solidDetections.length === 0) {
    if (isNewUserEligibleForMotivation) {
      return {
        alreadyReported: false,
        rateLimited: false,
        retryAfterSeconds: 0,
        reason: 'new_user_motivation',
        isMotivationBonus: true,
        points: 1,
        nearbyCount,
        sameSpotCount,
        nearbyAvgPollution,
        areaEcoScore,
        canSave: true,
        title: en ? 'Clean area — welcome bonus' : 'Zonă curată — bonus de început',
        description: en
          ? '+1 pt one-time starter bonus for your first scan.'
          : '+1 pct bonus unic pentru prima scanare.',
      };
    }

    return {
      alreadyReported: false,
      rateLimited: false,
      retryAfterSeconds: 0,
      reason: 'no_waste',
      isMotivationBonus: false,
      points: 0,
      nearbyCount,
      sameSpotCount,
      nearbyAvgPollution,
      areaEcoScore,
      canSave: true,
      title: en ? 'No waste confirmed' : 'Niciun deșeu confirmat',
      description: en
        ? '0 pts: Points are awarded only when waste is clearly detected.'
        : '0 pct: Punctele se acordă doar când deșeurile sunt detectate clar.',
    };
  }

  // 4. Strict dynamic points table based on valid detections & hazard priority
  const count = solidDetections.length;
  const avgConf = solidDetections.reduce((s, d) => s + d.confidence, 0) / count;
  const hasHazardous = solidDetections.some((item) => {
    const l = item.label.toLowerCase();
    return (
      l.includes('battery') ||
      l.includes('broken glass') ||
      l.includes('chemical') ||
      l.includes('aerosol')
    );
  });

  let basePoints: number;
  if (count === 1) {
    basePoints = hasHazardous ? 2 : 1;
  } else if (count === 2) {
    basePoints = hasHazardous ? 3 : 2;
  } else if (count <= 5) {
    basePoints = hasHazardous ? 5 : 3;
  } else if (count <= 10) {
    basePoints = hasHazardous ? 8 : 5;
  } else {
    basePoints = hasHazardous ? 12 : 9;
  }

  // Require high average confidence (>= 0.65) to earn exploration bonus in a brand-new area
  const explorationBonus = nearbyCount === 0 && avgConf >= 0.65 ? 1 : 0;
  const finalPoints = basePoints + explorationBonus;

  return {
    alreadyReported: false,
    rateLimited: false,
    retryAfterSeconds: 0,
    reason: null,
    isMotivationBonus: false,
    points: finalPoints,
    nearbyCount,
    sameSpotCount,
    nearbyAvgPollution,
    areaEcoScore,
    canSave: true,
    title:
      nearbyCount === 0 && explorationBonus > 0
        ? en
          ? 'New area discovered!'
          : 'Zonă nouă descoperită!'
        : en
          ? 'Verified waste report'
          : 'Raport deșeuri verificat',
    description:
      explorationBonus > 0
        ? en
          ? `+${finalPoints} pts (includes +${explorationBonus} exploration bonus)`
          : `+${finalPoints} pct (include +${explorationBonus} bonus explorare)`
        : en
          ? `+${finalPoints} pts based on verified detections`
          : `+${finalPoints} pct pe baza detecțiilor verificate`,
  };
}
