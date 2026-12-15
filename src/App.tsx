import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { Button, TabBar } from 'glisse';
import { copy, GREEN } from './copy';
import type {
  Appearance,
  CloudKitConfig,
  CloudSyncState,
  DialogConfig,
  Language,
  MapFilter,
  NotificationSettings,
  PartnerAccount,
  PartnerStatus,
  PortalSession,
  Report,
  ReportStatus,
  Reward,
  RewardRedemption,
  Tab,
  ThemeColors,
} from './types';
import {
  clearAllBlobStorage,
  clearPortalSession,
  createOfflineTransferToken,
  deleteAccountFromVault,
  deleteBusinessOfferFromCloudKit,
  deletePartnerFromCloudKit,
  DEMO_PROFILE_DEFAULTS,
  fetchBusinessOffersFromCloudKit,
  fetchOfferRedemptionsFromCloudKit,
  fetchPartnersFromCloudKit,
  generateRecoveryCode,
  hashSecretPBKDF2,
  loadBonusPoints,
  loadCloudKitConfig,
  loadPartnersFromStorage,
  loadPersistedState,
  loadPortalSession,
  loadRedemptionsFromStorage,
  loadRewardsFromStorage,
  recordReferralRewardInCloudKit,
  registerUserIdentityInCloudKit,
  sanitizeUsername,
  saveAccountToVault,
  saveAppearanceToStorage,
  saveBonusPoints,
  saveCloudKitConfig,
  saveCommunityReportsToStorage,
  saveLanguageToStorage,
  saveNotificationsToStorage,
  savePartnersToStorage,
  savePortalSession,
  saveProfileToStorage,
  saveRedemptionsToStorage,
  saveReportsToStorage,
  saveRewardsToStorage,
  saveUserScoreToCloudKit,
  setAuthenticatedInStorage,
  signOutSessionOnly,
  switchAccountStorage,
  syncOfferRedemptionToCloudKit,
  syncPartnerToCloudKit,
  testCloudKitConnection,
  updateAccountVaultPoints,
  upgradeLegacyAccountCredentials,
  uploadBusinessOfferToCloudKit,
} from './services/cloudkit';
import { migrateLegacyBlobIOSIfNeeded } from './services/legacyIosMigration';
import { removePasskey } from './services/passkey';
import { Onboarding, type OnboardingFinishPayload } from './components/Onboarding';
import { LoginView } from './components/LoginView';
import { ScanView } from './components/ScanView';
import { MapView } from './components/MapView';
import { RewardsView } from './components/RewardsView';
import { ProfileView } from './components/ProfileView';
import { CameraModal } from './components/CameraModal';
import { NoDetectionSheetModal, ResultSheetModal } from './components/ResultSheetModal';
import { AppDialog } from './components/AppDialog';
import {
  DetailSheets,
  type ActiveSheet,
} from './components/DetailSheets';
import { PortalAuthView } from './components/PortalAuthView';
import { PartnerDashboard } from './components/PartnerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { EcoHaptics } from './utils/haptics';
import { ScanRateLimiter } from './utils/scanRateLimiter';
import {
  calculateScanReward,
  localizedTrashName,
  type MLAnalysisResult,
} from './utils/wasteAnalyzer';
import { getAppPlatform, isNativeCapacitor } from './utils/platform';

type ScanFlow =
  | { type: 'idle' }
  | { type: 'capturing' }
  | { type: 'analyzing' }
  | { type: 'result'; report: Report }
  | { type: 'noDetection'; message: string };

const VALID_TABS: ReadonlySet<Tab> = new Set(['scan', 'map', 'rewards', 'profile']);

function getInitialTab(): Tab {
  if (typeof window === 'undefined') return 'scan';
  const raw = window.location.hash.replace(/^#/, '') as Tab;
  return VALID_TABS.has(raw) ? raw : 'scan';
}

function isPortalPath(pathname: string): boolean {
  return pathname === '/portal' || pathname.startsWith('/portal/') || pathname === '/login';
}

function getInitialPortalActive(): boolean {
  if (typeof window === 'undefined') return false;
  if (isPortalPath(window.location.pathname)) return true;
  if (isNativeCapacitor()) return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'mobile' || params.get('app') === '1') return false;
  const hashTab = window.location.hash.replace(/^#/, '') as Tab;
  if (VALID_TABS.has(hashTab)) return false;
  return getAppPlatform() === 'web' && window.innerWidth >= 768;
}

function getCurrentLocation(language: Language): Promise<{ lat: number; lng: number; text: string }> {
  return new Promise((resolve) => {
    const fallback =
      language === 'ro'
        ? { lat: 44.4362, lng: 26.0911, text: '44.436, 26.091' }
        : { lat: 37.7852, lng: -122.4081, text: '37.785, -122.408' };
    if (!navigator.geolocation) {
      resolve(fallback);
      return;
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, 2500);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        resolve({
          lat,
          lng,
          text: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
        });
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(fallback);
      },
      { enableHighAccuracy: false, timeout: 2200, maximumAge: 60000 }
    );
  });
}

export default function App() {
  const initial = loadPersistedState();

  const [onboarded, setOnboarded] = useState<boolean>(initial.onboarded);
  const [authenticated, setAuthenticated] = useState<boolean>(initial.authenticated);
  const [name, setName] = useState<string>(initial.profile?.firstName ?? '');
  const [username, setUsername] = useState<string>(initial.profile?.username ?? '');
  const [passwordHash, setPasswordHash] = useState<string | undefined>(
    initial.profile?.passwordHash
  );
  const [recoveryCodeHash, setRecoveryCodeHash] = useState<string | undefined>(
    initial.profile?.recoveryCodeHash
  );
  const [recoveryCodePreview, setRecoveryCodePreview] = useState<string | undefined>(
    initial.profile?.recoveryCodePreview
  );
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | undefined>(
    initial.profile?.avatarDataUrl
  );
  const [bonusPoints, setBonusPoints] = useState<number>(() => loadBonusPoints());
  const [language, setLanguage] = useState<Language>(initial.language);
  const [reports, setReports] = useState<Report[]>(initial.reports);
  const [communityReports, setCommunityReports] = useState<Report[]>(initial.communityReports);
  const [appearance, setAppearance] = useState<Appearance>(initial.appearance);
  const [notifications, setNotifications] = useState<NotificationSettings>(
    initial.notifications
  );
  const [cloudKitConfig, setCloudKitConfig] = useState<CloudKitConfig>(() =>
    loadCloudKitConfig()
  );
  const [syncState, setSyncState] = useState<CloudSyncState>(() =>
    loadCloudKitConfig().enabled ? 'synced' : 'local'
  );

  // Rewards, Partners & Desktop Portal state
  const [partners, setPartners] = useState<PartnerAccount[]>(() => loadPartnersFromStorage());
  const [rewards, setRewards] = useState<Reward[]>(() => loadRewardsFromStorage());
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>(() =>
    loadRedemptionsFromStorage()
  );
  const [portalSession, setPortalSession] = useState<PortalSession | null>(() =>
    loadPortalSession()
  );
  const [portalActive, setPortalActive] = useState<boolean>(() =>
    getInitialPortalActive()
  );

  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  const [tab, setTab] = useState<Tab>(() => getInitialTab());
  const [mapFilter, setMapFilter] = useState<MapFilter>('all');
  const [focusReportId, setFocusReportId] = useState<string | null>(null);
  const [scanFlow, setScanFlow] = useState<ScanFlow>({ type: 'idle' });
  const analyzeTimerRef = useRef<number | null>(null);
  const analyzeSeqRef = useRef(0);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);

  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  // Automatic one-time migration for existing BlobIOS (Swift) users updating on iOS
  useEffect(() => {
    let active = true;
    void migrateLegacyBlobIOSIfNeeded().then((migrated) => {
      if (!active || !migrated) return;
      setName(migrated.firstName);
      setUsername(migrated.username);
      setReports(migrated.reports);
      setBonusPoints(migrated.bonusPoints);
      if (migrated.language) setLanguage(migrated.language);
      if (migrated.appearance) setAppearance(migrated.appearance);
      if (migrated.avatarDataUrl) setAvatarDataUrl(migrated.avatarDataUrl);
      setOnboarded(true);
      setAuthenticated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPortalActive(getInitialPortalActive());
    };
    const onHashChange = () => {
      const next = window.location.hash.replace(/^#/, '') as Tab;
      if (VALID_TABS.has(next)) {
        setFocusReportId(null);
        setTab(next);
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  useEffect(() => {
    if (portalActive || !onboarded || !authenticated || typeof window === 'undefined') return;
    const targetHash = `#${tab}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
    }
  }, [tab, portalActive, onboarded, authenticated]);

  const isDark =
    appearance === 'dark' || (appearance === 'automatic' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    root.setAttribute('data-platform', getAppPlatform());
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Sync Business Partners, Offers & Redemptions from CloudKit (NO scan/report cloud syncs)
  useEffect(() => {
    if (!cloudKitConfig.enabled) return;
    let cancelled = false;
    setSyncState('connecting');
    Promise.all([
      fetchPartnersFromCloudKit(cloudKitConfig),
      fetchBusinessOffersFromCloudKit(cloudKitConfig),
      fetchOfferRedemptionsFromCloudKit(cloudKitConfig),
    ])
      .then(([fetchedPartners, fetchedOffers, fetchedRedemptions]) => {
        if (cancelled) return;
        if (fetchedPartners.length > 0) {
          setPartners((prev) => {
            const byId = new Map(prev.map((p) => [p.id, p]));
            for (const p of fetchedPartners) byId.set(p.id, p);
            const merged = Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
            savePartnersToStorage(merged);
            return merged;
          });
        }
        if (fetchedOffers.length > 0) {
          setRewards((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            for (const r of fetchedOffers) byId.set(r.id, r);
            const merged = Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
            saveRewardsToStorage(merged);
            return merged;
          });
        }
        if (fetchedRedemptions.length > 0) {
          setRedemptions((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            for (const r of fetchedRedemptions) byId.set(r.id, r);
            const merged = Array.from(byId.values()).sort((a, b) => b.redeemedAt - a.redeemedAt);
            saveRedemptionsToStorage(merged);
            return merged;
          });
        }
        setSyncState('synced');
      })
      .catch(() => {
        if (!cancelled) setSyncState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [cloudKitConfig]);

  const navigatePortal = (open: boolean) => {
    setPortalActive(open);
    if (typeof window !== 'undefined') {
      const target = open ? '/portal' : '/?mode=mobile';
      const current = `${window.location.pathname}${window.location.search}`;
      if (current !== target) {
        window.history.pushState({}, '', target);
      }
    }
  };

  const t = copy[language];

  const colors: ThemeColors = isDark
    ? {
        bg: '#000000',
        surface: '#171719',
        surfaceSecondary: '#242426',
        text: '#FFFFFF',
        secondary: '#8E8E93',
        border: 'rgba(255, 255, 255, 0.08)',
        nav: 'rgba(24, 24, 28, 0.80)',
      }
    : {
        bg: '#F2F2F7',
        surface: '#FFFFFF',
        surfaceSecondary: '#EAEAEF',
        text: '#000000',
        secondary: '#8E8E93',
        border: 'rgba(60, 60, 67, 0.12)',
        nav: 'rgba(255, 255, 255, 0.84)',
      };

  const showAlert = (title: string, message?: string) => {
    setDialog({
      title,
      message,
      actions: [{ label: 'OK', variant: 'primary' }],
    });
  };

  const activeUsername = username || DEMO_PROFILE_DEFAULTS.username;
  const earnedPoints = useMemo(
    () =>
      reports.reduce((sum, r) => sum + (r.pointsEarned ?? 10), 0) + bonusPoints,
    [reports, bonusPoints]
  );
  const userRedemptions = useMemo(
    () => redemptions.filter((r) => r.username === activeUsername),
    [redemptions, activeUsername]
  );
  const spentPoints = useMemo(
    () => userRedemptions.reduce((sum, r) => sum + r.pointsCost, 0),
    [userRedemptions]
  );
  const availablePoints = Math.max(0, earnedPoints - spentPoints);

  const liveEcoScore = useMemo(() => {
    if (reports.length === 0) return 10.0;
    const avg =
      reports.reduce((acc, r) => acc + (10.5 - r.score * 0.65), 0) / reports.length;
    return Math.max(1.0, Math.min(10.0, avg));
  }, [reports]);

  const visibleUserRewards = useMemo(() => {
    const suspendedIds = new Set(
      partners.filter((p) => p.status === 'suspended').map((p) => p.id)
    );
    return rewards.filter((r) => !suspendedIds.has(r.partnerId));
  }, [rewards, partners]);

  const allAdminReports = useMemo(() => {
    const byId = new Map<string, Report>();
    for (const r of communityReports) byId.set(r.id, r);
    for (const r of reports) byId.set(r.id, r);
    return Array.from(byId.values()).sort((a, b) => b.timestamp - a.timestamp);
  }, [reports, communityReports]);

  // Keep local account vault points synchronized so switching accounts or reopening preserves exact balance
  useEffect(() => {
    if (!onboarded || !username) return;
    updateAccountVaultPoints(activeUsername, availablePoints, bonusPoints);
  }, [onboarded, username, activeUsername, availablePoints, bonusPoints]);

  const finishOnboarding = async (payload: OnboardingFinishPayload) => {
    const cleanName = payload.firstName.trim() || DEMO_PROFILE_DEFAULTS.firstName;
    const cleanUser =
      sanitizeUsername(payload.username) || DEMO_PROFILE_DEFAULTS.username;
    const nextPasswordHash = payload.passwordHash ?? passwordHash;
    const nextRecoveryHash = payload.recoveryCodeHash ?? recoveryCodeHash;
    const nextRecoveryPreview = payload.recoveryCodePreview ?? recoveryCodePreview;

    let mergedRedemptions = redemptions;
    if (payload.restoredRedemptions && payload.restoredRedemptions.length > 0) {
      const byId = new Map(redemptions.map((r) => [r.id, r]));
      for (const item of payload.restoredRedemptions) {
        byId.set(item.id, item);
      }
      mergedRedemptions = Array.from(byId.values()).sort((a, b) => b.redeemedAt - a.redeemedAt);
      setRedemptions(mergedRedemptions);
      saveRedemptionsToStorage(mergedRedemptions);
    } else if (payload.isLoginRecovery && cloudKitConfig.enabled) {
      try {
        const fetchedRedemptions = await fetchOfferRedemptionsFromCloudKit(cloudKitConfig);
        if (fetchedRedemptions.length > 0) {
          const byId = new Map(redemptions.map((r) => [r.id, r]));
          for (const item of fetchedRedemptions) {
            byId.set(item.id, item);
          }
          mergedRedemptions = Array.from(byId.values()).sort(
            (a, b) => b.redeemedAt - a.redeemedAt
          );
          setRedemptions(mergedRedemptions);
          saveRedemptionsToStorage(mergedRedemptions);
        }
      } catch {
        // Use locally cached redemptions
      }
    }

    const userSpent = mergedRedemptions
      .filter((r) => sanitizeUsername(r.username) === cleanUser)
      .reduce((sum, r) => sum + r.pointsCost, 0);
    const scanPts = reports.reduce((sum, r) => sum + (r.pointsEarned ?? 10), 0);

    let nextBonusPoints = bonusPoints;
    if (payload.isLoginRecovery && payload.recoveredPoints !== undefined) {
      nextBonusPoints = Math.max(0, payload.recoveredPoints + userSpent - scanPts);
      setBonusPoints(nextBonusPoints);
      saveBonusPoints(nextBonusPoints);
    } else if (payload.referralCode && payload.referralCode !== cleanUser) {
      nextBonusPoints = bonusPoints + 5;
      setBonusPoints(nextBonusPoints);
      saveBonusPoints(nextBonusPoints);
    }

    const computedAvailable = Math.max(0, scanPts + nextBonusPoints - userSpent);

    const profile = {
      firstName: cleanName,
      username: cleanUser,
      passwordHash: nextPasswordHash,
      recoveryCodeHash: nextRecoveryHash,
      recoveryCodePreview: nextRecoveryPreview,
      avatarDataUrl,
      language,
      referredBy: payload.referralCode,
      bonusPoints: nextBonusPoints,
      createdAt: Date.now(),
    };

    saveProfileToStorage(profile);
    if (nextPasswordHash) {
      saveAccountToVault({
        username: cleanUser,
        displayName: cleanName,
        passwordHash: nextPasswordHash,
        recoveryCodeHash: nextRecoveryHash,
        recoveryCodePreview: nextRecoveryPreview,
        availablePoints: computedAvailable,
        bonusPoints: nextBonusPoints,
        updatedAt: Date.now(),
      });
    }

    setName(cleanName);
    setUsername(cleanUser);
    setPasswordHash(nextPasswordHash);
    setRecoveryCodeHash(nextRecoveryHash);
    setRecoveryCodePreview(nextRecoveryPreview);
    setOnboarded(true);
    setAuthenticated(true);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        await registerUserIdentityInCloudKit(cloudKitConfig, {
          username: cleanUser,
          displayName: cleanName,
          referredBy: payload.referralCode,
          score: computedAvailable,
          passwordHash: nextPasswordHash,
          recoveryCodeHash: nextRecoveryHash,
          allowDeviceTransfer: Boolean(payload.isLoginRecovery),
        });
        if (payload.referralCode && payload.referralCode !== cleanUser) {
          await recordReferralRewardInCloudKit(
            cloudKitConfig,
            cleanUser,
            payload.referralCode
          );
        }
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  const handleUpdateAvatar = (dataUrl: string) => {
    setAvatarDataUrl(dataUrl);
    saveProfileToStorage({
      firstName: name,
      username,
      passwordHash,
      recoveryCodeHash,
      recoveryCodePreview,
      avatarDataUrl: dataUrl,
      language,
      bonusPoints,
      createdAt: Date.now(),
    });
  };

  const showCooldownAlert = (formattedRemaining: string) => {
    const en = language === 'en';
    showAlert(
      en ? 'Scan limit reached' : 'Limită de scanare atinsă',
      en
        ? `You have performed more than 10 scans in one minute. To prevent spam and abuse, please wait 5 minutes before scanning again (remaining: ${formattedRemaining}).`
        : `Ai efectuat mai mult de 10 scanări într-un minut. Pentru a preveni spam-ul, te rugăm să aștepți 5 minute înainte de o nouă scanare (rămas: ${formattedRemaining}).`
    );
  };

  const cancelAnalyzing = () => {
    EcoHaptics.tap('light');
    analyzeSeqRef.current += 1;
    if (analyzeTimerRef.current !== null) {
      window.clearTimeout(analyzeTimerRef.current);
      analyzeTimerRef.current = null;
    }
    EcoHaptics.stopRamping();
    setScanFlow({ type: 'idle' });
  };

  // Exact Swift HomeView.analyze(_:image:) flow
  const handleCameraScanResult = (
    analysisResult: MLAnalysisResult,
    photoDataUrl?: string
  ) => {
    analyzeSeqRef.current += 1;
    const seq = analyzeSeqRef.current;
    if (analyzeTimerRef.current !== null) {
      window.clearTimeout(analyzeTimerRef.current);
      analyzeTimerRef.current = null;
    }

    setScanFlow({ type: 'analyzing' });

    analyzeTimerRef.current = window.setTimeout(async () => {
      analyzeTimerRef.current = null;
      if (seq !== analyzeSeqRef.current) {
        EcoHaptics.stopRamping();
        return;
      }

      if (!analysisResult.hasDetection) {
        EcoHaptics.stopRamping();
        EcoHaptics.notification('warning');
        setScanFlow({ type: 'noDetection', message: analysisResult.summary });
        return;
      }

      const canProceed = ScanRateLimiter.recordScan();
      if (!canProceed) {
        EcoHaptics.stopRamping();
        EcoHaptics.notification('warning');
        setScanFlow({ type: 'idle' });
        showCooldownAlert(ScanRateLimiter.formattedRemainingTime);
        return;
      }

      const loc = await getCurrentLocation(language);
      if (seq !== analyzeSeqRef.current) {
        EcoHaptics.stopRamping();
        return;
      }

      const reward = calculateScanReward(
        reports,
        { lat: loc.lat, lng: loc.lng },
        analysisResult.detectedObjects,
        language
      );
      const isSpamScan = reward.points === 0;
      const now = Date.now();
      const topLabel = analysisResult.detectedObjects[0]?.label;
      const defaultTitle = topLabel
        ? localizedTrashName(topLabel, language)
        : `Scan #${reports.length + 1}`;

      const newReport: Report = {
        id: `${now}`,
        score: analysisResult.estimatedPollutionScore,
        title: defaultTitle,
        date: new Date(now).toLocaleDateString(language === 'ro' ? 'ro-RO' : 'en-GB'),
        timestamp: now,
        place: loc.text,
        lat: loc.lat,
        lng: loc.lng,
        category: analysisResult.category,
        status: 'reported',
        photoDataUrl: isSpamScan ? undefined : photoDataUrl,
        ownerUsername: activeUsername,
        pointsEarned: reward.points,
        detectionResult: analysisResult.summary,
        detectedLabels: analysisResult.detectedObjects.map((o) => o.label),
        frequencyTitle: reward.title,
        frequencyDescription: reward.description,
      };

      if (!isSpamScan) {
        const updated = [newReport, ...reports];
        setReports(updated);
        saveReportsToStorage(updated);

        const nextAvailable = Math.max(
          0,
          updated.reduce((sum, r) => sum + (r.pointsEarned ?? 10), 0) +
            bonusPoints -
            spentPoints
        );
        if (cloudKitConfig.enabled) {
          setSyncState('connecting');
          saveUserScoreToCloudKit(cloudKitConfig, activeUsername, nextAvailable)
            .then(() => setSyncState('synced'))
            .catch(() => setSyncState('error'));
        }
      }

      EcoHaptics.stopRampingWithFinish();
      setScanFlow({ type: 'result', report: newReport });
    }, 800);
  };

  const handleDeleteReport = (id: string) => {
    const updated = reports.filter((r) => r.id !== id);
    setReports(updated);
    saveReportsToStorage(updated);
  };

  const handleRedeemReward = async (reward: Reward): Promise<RewardRedemption> => {
    if (availablePoints < reward.pointsCost) {
      throw new Error('Insufficient points');
    }

    const now = Date.now();
    const code = `BLOB-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${String(now).slice(-2)}`;
    const voucher: RewardRedemption = {
      id: `red-${now}`,
      rewardId: reward.id,
      rewardTitle: reward.title,
      partnerId: reward.partnerId,
      partnerName: reward.partnerName,
      username: activeUsername,
      pointsCost: reward.pointsCost,
      code,
      redeemedAt: now,
    };

    const nextRedemptions = [voucher, ...redemptions];
    setRedemptions(nextRedemptions);
    saveRedemptionsToStorage(nextRedemptions);

    const updatedReward: Reward = {
      ...reward,
      redemptionCount: reward.redemptionCount + 1,
    };
    const nextRewards = rewards.map((r) => (r.id === reward.id ? updatedReward : r));
    setRewards(nextRewards);
    saveRewardsToStorage(nextRewards);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        const recName = await syncOfferRedemptionToCloudKit(cloudKitConfig, voucher);
        if (recName) {
          const withRec = nextRedemptions.map((item) =>
            item.id === voucher.id ? { ...item, cloudKitRecordName: recName } : item
          );
          setRedemptions(withRec);
          saveRedemptionsToStorage(withRec);
        }
        await uploadBusinessOfferToCloudKit(cloudKitConfig, updatedReward);
        await saveUserScoreToCloudKit(
          cloudKitConfig,
          activeUsername,
          Math.max(0, availablePoints - reward.pointsCost)
        );
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }

    EcoHaptics.playPaymentSuccessFeedback();
    return voucher;
  };

  // --- Portal & Business Partner CloudKit Route Handlers ---

  const handlePortalAuthenticated = (session: PortalSession) => {
    setPortalSession(session);
    savePortalSession(session);
  };

  const handlePortalSignOut = () => {
    clearPortalSession();
    setPortalSession(null);
  };

  const handleRegisterPartner = async (partner: PartnerAccount) => {
    const next = [partner, ...partners];
    setPartners(next);
    savePartnersToStorage(next);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        const recName = await syncPartnerToCloudKit(cloudKitConfig, partner);
        if (recName) {
          const withRec = next.map((p) =>
            p.id === partner.id ? { ...p, cloudKitRecordName: recName } : p
          );
          setPartners(withRec);
          savePartnersToStorage(withRec);
        }
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  const handleCreateReward = async (
    input: Omit<Reward, 'id' | 'redemptionCount' | 'createdAt'>
  ) => {
    const created: Reward = {
      ...input,
      id: `rew-${Date.now()}`,
      redemptionCount: 0,
      createdAt: Date.now(),
    };
    const next = [created, ...rewards];
    setRewards(next);
    saveRewardsToStorage(next);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        const recName = await uploadBusinessOfferToCloudKit(cloudKitConfig, created);
        if (recName) {
          const withRec = next.map((r) =>
            r.id === created.id ? { ...r, cloudKitRecordName: recName } : r
          );
          setRewards(withRec);
          saveRewardsToStorage(withRec);
        }
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  const handleUpdateReward = async (updated: Reward) => {
    const next = rewards.map((r) => (r.id === updated.id ? updated : r));
    setRewards(next);
    saveRewardsToStorage(next);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        await uploadBusinessOfferToCloudKit(cloudKitConfig, updated);
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  const handleDeleteReward = async (rewardId: string) => {
    const target = rewards.find((r) => r.id === rewardId);
    const next = rewards.filter((r) => r.id !== rewardId);
    setRewards(next);
    saveRewardsToStorage(next);

    if (cloudKitConfig.enabled && target?.cloudKitRecordName) {
      setSyncState('connecting');
      try {
        await deleteBusinessOfferFromCloudKit(cloudKitConfig, target.cloudKitRecordName);
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  // Local-only Admin Zone updates (scans are never stored in CloudKit)
  const handleUpdateReportStatus = async (reportId: string, status: ReportStatus) => {
    const now = Date.now();
    const applyUpdate = (list: Report[]) =>
      list.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status,
              cleanedAt: status === 'cleaned' ? now : undefined,
              cleanedBy: status === 'cleaned' ? portalSession?.email : undefined,
            }
          : r
      );

    if (reports.some((r) => r.id === reportId)) {
      const nextReports = applyUpdate(reports);
      setReports(nextReports);
      saveReportsToStorage(nextReports);
    }
    if (communityReports.some((r) => r.id === reportId)) {
      const nextCommunity = applyUpdate(communityReports);
      setCommunityReports(nextCommunity);
      saveCommunityReportsToStorage(nextCommunity);
    }
  };

  const handleDeleteReportAdmin = async (reportId: string) => {
    if (reports.some((r) => r.id === reportId)) {
      const nextReports = reports.filter((r) => r.id !== reportId);
      setReports(nextReports);
      saveReportsToStorage(nextReports);
    }
    if (communityReports.some((r) => r.id === reportId)) {
      const nextCommunity = communityReports.filter((r) => r.id !== reportId);
      setCommunityReports(nextCommunity);
      saveCommunityReportsToStorage(nextCommunity);
    }
  };

  const handleUpdatePartnerStatus = async (partnerId: string, status: PartnerStatus) => {
    const next = partners.map((p) => (p.id === partnerId ? { ...p, status } : p));
    setPartners(next);
    savePartnersToStorage(next);

    const updated = next.find((p) => p.id === partnerId);
    if (cloudKitConfig.enabled && updated) {
      setSyncState('connecting');
      try {
        await syncPartnerToCloudKit(cloudKitConfig, updated);
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  const handleDeletePartner = async (partnerId: string) => {
    const targetPartner = partners.find((p) => p.id === partnerId);
    const partnerOffers = rewards.filter((r) => r.partnerId === partnerId);

    const nextPartners = partners.filter((p) => p.id !== partnerId);
    setPartners(nextPartners);
    savePartnersToStorage(nextPartners);

    const nextRewards = rewards.filter((r) => r.partnerId !== partnerId);
    setRewards(nextRewards);
    saveRewardsToStorage(nextRewards);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        if (targetPartner?.cloudKitRecordName) {
          await deletePartnerFromCloudKit(cloudKitConfig, targetPartner.cloudKitRecordName);
        }
        for (const offer of partnerOffers) {
          if (offer.cloudKitRecordName) {
            await deleteBusinessOfferFromCloudKit(cloudKitConfig, offer.cloudKitRecordName);
          }
        }
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  const handleToggleRewardActive = async (reward: Reward) => {
    await handleUpdateReward({ ...reward, active: !reward.active });
  };

  const handleSaveCloudKit = async (cfg: CloudKitConfig) => {
    saveCloudKitConfig(cfg);
    setCloudKitConfig(cfg);
    if (!cfg.enabled) {
      setSyncState('local');
      setActiveSheet(null);
      showAlert('Blob', t.cloudkitLocalOnly);
      return;
    }

    setSyncState('connecting');
    const result = await testCloudKitConnection(cfg);
    if (result.ok) {
      setSyncState('synced');
      if (onboarded && username) {
        await registerUserIdentityInCloudKit(cfg, {
          username,
          displayName: name || username,
          score: availablePoints,
        }).catch(() => {});
      }
      setActiveSheet(null);
      showAlert('Blob', t.cloudkitConnected);
    } else {
      setSyncState('error');
      showAlert('CloudKit', result.message);
    }
  };

  const handleSyncNow = async () => {
    if (!cloudKitConfig.enabled) return;
    setSyncState('connecting');
    try {
      if (onboarded && username) {
        await registerUserIdentityInCloudKit(cloudKitConfig, {
          username,
          displayName: name || username,
          score: availablePoints,
        });
      }
      for (const partner of partners.slice(0, 15)) {
        await syncPartnerToCloudKit(cloudKitConfig, partner);
      }
      for (const reward of rewards.slice(0, 30)) {
        await uploadBusinessOfferToCloudKit(cloudKitConfig, reward);
      }
      const [fetchedPartners, fetchedOffers, fetchedRedemptions] = await Promise.all([
        fetchPartnersFromCloudKit(cloudKitConfig),
        fetchBusinessOffersFromCloudKit(cloudKitConfig),
        fetchOfferRedemptionsFromCloudKit(cloudKitConfig),
      ]);
      if (fetchedPartners.length > 0) {
        setPartners(fetchedPartners);
        savePartnersToStorage(fetchedPartners);
      }
      if (fetchedOffers.length > 0) {
        setRewards(fetchedOffers);
        saveRewardsToStorage(fetchedOffers);
      }
      if (fetchedRedemptions.length > 0) {
        setRedemptions(fetchedRedemptions);
        saveRedemptionsToStorage(fetchedRedemptions);
      }
      setSyncState('synced');
      showAlert('Blob', t.cloudkitConnected);
    } catch (err) {
      setSyncState('error');
      showAlert('CloudKit', err instanceof Error ? err.message : 'Sync failed');
    }
  };

  if (portalActive) {
    return (
      <>
        {!portalSession ? (
          <PortalAuthView
            language={language}
            colors={colors}
            isDark={isDark}
            partners={partners}
            onBackToApp={() => navigatePortal(false)}
            onToggleTheme={() => {
              const next: Appearance = isDark ? 'light' : 'dark';
              setAppearance(next);
              saveAppearanceToStorage(next);
            }}
            onAuthenticated={handlePortalAuthenticated}
            onRegisterPartner={handleRegisterPartner}
          />
        ) : portalSession.role === 'partner' ? (
          <PartnerDashboard
            session={portalSession}
            partner={partners.find((p) => p.id === portalSession.partnerId)}
            language={language}
            colors={colors}
            isDark={isDark}
            rewards={rewards.filter((r) => r.partnerId === portalSession.partnerId)}
            redemptions={redemptions.filter((r) => r.partnerId === portalSession.partnerId)}
            onCreateReward={handleCreateReward}
            onUpdateReward={handleUpdateReward}
            onDeleteReward={handleDeleteReward}
            onToggleTheme={() => {
              const next: Appearance = isDark ? 'light' : 'dark';
              setAppearance(next);
              saveAppearanceToStorage(next);
            }}
            onSignOut={handlePortalSignOut}
            onBackToApp={() => navigatePortal(false)}
          />
        ) : (
          <AdminDashboard
            session={portalSession}
            language={language}
            colors={colors}
            isDark={isDark}
            allReports={allAdminReports}
            partners={partners}
            rewards={rewards}
            cloudKitConfig={cloudKitConfig}
            syncState={syncState}
            onUpdateReportStatus={handleUpdateReportStatus}
            onDeleteReportAdmin={handleDeleteReportAdmin}
            onUpdatePartnerStatus={handleUpdatePartnerStatus}
            onDeletePartner={handleDeletePartner}
            onToggleRewardActive={handleToggleRewardActive}
            onSaveCloudKit={handleSaveCloudKit}
            onSyncNow={handleSyncNow}
            onToggleTheme={() => {
              const next: Appearance = isDark ? 'light' : 'dark';
              setAppearance(next);
              saveAppearanceToStorage(next);
            }}
            onSignOut={handlePortalSignOut}
            onBackToApp={() => navigatePortal(false)}
          />
        )}

        <AppDialog
          dialog={dialog}
          onClose={() => setDialog(null)}
          colors={colors}
          isDark={isDark}
        />
      </>
    );
  }

  return (
    <div
      className="flex h-[100dvh] w-full justify-center overflow-hidden"
      style={{
        backgroundColor: isDark ? '#000000' : '#E5E5EA',
      }}
    >
      {/* Discrete Desktop-Only Entry Point to Partner & Admin Portal */}
      <div className="fixed top-4 right-5 z-[1100] hidden md:flex">
        <Button
          variant="glass"
          size="md"
          icon={<Building2 size={16} />}
          onClick={() => navigatePortal(true)}
          aria-label={t.portalTrigger}
        >
          {t.portalTrigger}
        </Button>
      </div>

      <div
        className="relative flex h-full w-full max-w-[440px] flex-col overflow-hidden sm:shadow-[0_24px_60px_rgba(0,0,0,0.18)]"
        style={{ backgroundColor: colors.bg }}
      >
        {!onboarded ? (
          <div className="no-scrollbar h-full overflow-y-auto">
            <Onboarding
              name={name}
              setName={setName}
              username={username}
              setUsername={setUsername}
              language={language}
              setLanguage={(v) => {
                setLanguage(v);
                saveLanguageToStorage(v);
              }}
              cloudKitConfig={cloudKitConfig}
              finish={finishOnboarding}
              colors={colors}
              isDark={isDark}
            />
          </div>
        ) : !authenticated ? (
          <div className="no-scrollbar h-full overflow-y-auto">
            <LoginView
              name={name}
              username={username}
              passwordHash={passwordHash}
              recoveryCodeHash={recoveryCodeHash}
              language={language}
              colors={colors}
              isDark={isDark}
              onSuccess={() => {
                setAuthenticatedInStorage(true);
                setAuthenticated(true);
              }}
              onSwitchAccount={() => {
                updateAccountVaultPoints(activeUsername, availablePoints, bonusPoints);
                switchAccountStorage();
                saveReportsToStorage([]);
                saveBonusPoints(0);
                removePasskey();
                setReports([]);
                setBonusPoints(0);
                setAuthenticated(false);
                setOnboarded(false);
                setName('');
                setUsername('');
                setPasswordHash(undefined);
                setRecoveryCodeHash(undefined);
                setRecoveryCodePreview(undefined);
                setAvatarDataUrl(undefined);
              }}
            />
          </div>
        ) : (
          <>
            <main
              className={
                tab === 'map'
                  ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden'
                  : 'no-scrollbar relative min-h-0 flex-1 overflow-y-auto'
              }
            >
              {tab === 'scan' && (
                <ScanView
                  name={name}
                  username={username}
                  language={language}
                  reports={reports}
                  communityReports={communityReports}
                  availablePoints={availablePoints}
                  colors={colors}
                  isDark={isDark}
                  onOpenCamera={() => setScanFlow({ type: 'capturing' })}
                  onCooldownAlert={showCooldownAlert}
                  onOpenZones={() => setActiveSheet('zones')}
                  onOpenTrend={() => setActiveSheet('trend')}
                  onShowPoints={() => setTab('rewards')}
                />
              )}

              {tab === 'map' && (
                <MapView
                  reports={reports}
                  communityReports={communityReports}
                  mapFilter={mapFilter}
                  setMapFilter={setMapFilter}
                  language={language}
                  colors={colors}
                  isDark={isDark}
                  focusReportId={focusReportId}
                  onAlert={showAlert}
                />
              )}

              {tab === 'rewards' && (
                <RewardsView
                  language={language}
                  colors={colors}
                  isDark={isDark}
                  availablePoints={availablePoints}
                  earnedPoints={earnedPoints}
                  spentPoints={spentPoints}
                  rewards={visibleUserRewards}
                  redemptions={userRedemptions}
                  onRedeem={handleRedeemReward}
                  partners={partners}
                  portalSession={portalSession}
                  onAuthenticatedPartner={handlePortalAuthenticated}
                  onRegisterPartner={handleRegisterPartner}
                  onPartnerSignOut={handlePortalSignOut}
                  onCreateOffer={handleCreateReward}
                  onDeleteOffer={handleDeleteReward}
                  onOpenFullPortal={() => navigatePortal(true)}
                />
              )}

              {tab === 'profile' && (
                <ProfileView
                  name={name}
                  username={username}
                  avatarDataUrl={avatarDataUrl}
                  language={language}
                  reports={reports}
                  availablePoints={availablePoints}
                  appearance={appearance}
                  colors={colors}
                  isDark={isDark}
                  onUpdateAvatar={handleUpdateAvatar}
                  onChooseAppearance={() => setActiveSheet('appearance')}
                  onOpenNotifications={() => setActiveSheet('notifications')}
                  onOpenPrivacy={() => setActiveSheet('privacy')}
                  onOpenHelp={() => setActiveSheet('help')}
                  onOpenZones={() => setActiveSheet('zones')}
                  onOpenPoints={() => setTab('rewards')}
                  onOpenTrend={() => setActiveSheet('trend')}
                  needsPasswordSetup={onboarded && !passwordHash}
                  onSignOut={() => {
                    setDialog({
                      title: t.signOut,
                      message: t.signOutConfirm,
                      actions: [
                        {
                          label: t.signOut,
                          variant: 'destructive',
                          onPress: () => {
                            signOutSessionOnly();
                            setAuthenticated(false);
                            setTab('scan');
                          },
                        },
                        { label: t.cancel, variant: 'cancel' },
                      ],
                    });
                  }}
                  onDeleteAccount={() => {
                    setDialog({
                      title: t.delete,
                      message: t.deleteConfirm,
                      actions: [
                        {
                          label: t.delete,
                          variant: 'destructive',
                          onPress: () => {
                            deleteAccountFromVault(activeUsername);
                            clearAllBlobStorage();
                            removePasskey();
                            setBonusPoints(0);
                            setAuthenticated(false);
                            setOnboarded(false);
                            setReports([]);
                            setName('');
                            setUsername('');
                            setPasswordHash(undefined);
                            setRecoveryCodeHash(undefined);
                            setRecoveryCodePreview(undefined);
                            setAvatarDataUrl(undefined);
                            setTab('scan');
                          },
                        },
                        { label: t.cancel, variant: 'cancel' },
                      ],
                    });
                  }}
                />
              )}
            </main>

            {/* Floating Glisse Liquid Glass 4-Tab Bar (Scan · Map · Rewards · Profile) */}
            <div className="blob-tabbar-dock">
              <TabBar
                aria-label={language === 'ro' ? 'Navigare principală' : 'Primary navigation'}
                className="blob-tab-bar"
                value={tab}
                onValueChange={(next) => {
                  EcoHaptics.tap('light');
                  setFocusReportId(null);
                  setTab(next as Tab);
                }}
                items={[
                  {
                    value: 'scan',
                    label: t.scan,
                    icon: (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.1}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
                        <circle cx="12" cy="12" r="2.2" fill={tab === 'scan' ? 'currentColor' : 'none'} />
                      </svg>
                    ),
                  },
                  {
                    value: 'map',
                    label: t.map,
                    icon: (
                      <svg
                        viewBox="0 0 24 24"
                        fill={tab === 'map' ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6z" />
                        <path
                          d="M9 3v15M15 6v15"
                          stroke={tab === 'map' ? (isDark ? '#1c1c1e' : '#ffffff') : 'currentColor'}
                          strokeWidth={1.8}
                        />
                      </svg>
                    ),
                  },
                  {
                    value: 'rewards',
                    label: t.rewardsTab,
                    icon: (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect
                          x="3"
                          y="8"
                          width="18"
                          height="4"
                          rx="1"
                          fill={tab === 'rewards' ? 'currentColor' : 'none'}
                        />
                        <path d="M12 8v13" />
                        <path
                          d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"
                          fill={tab === 'rewards' ? 'currentColor' : 'none'}
                          fillOpacity={tab === 'rewards' ? 0.22 : 0}
                        />
                        <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
                      </svg>
                    ),
                  },
                  {
                    value: 'profile',
                    label: t.profileTab,
                    icon: (
                      <svg
                        viewBox="0 0 24 24"
                        fill={tab === 'profile' ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="8" r="4" />
                        <path d="M5 20a7 7 0 0 1 14 0" />
                      </svg>
                    ),
                  },
                ]}
              />
            </div>

            {/* Analyzing Floating Capsule Overlay (matching BlobIOS HomeView) */}
            {scanFlow.type === 'analyzing' && (
              <div
                className="pointer-events-none fixed right-0 left-0 z-[1080] flex justify-center px-4"
                style={{ bottom: 'calc(84px + env(safe-area-inset-bottom, 0px))' }}
              >
                <div
                  className="pointer-events-auto flex items-center gap-[10px] rounded-full border px-[16px] py-[10px] backdrop-blur-xl"
                  style={{
                    backgroundColor: isDark
                      ? 'rgba(30, 30, 34, 0.86)'
                      : 'rgba(255, 255, 255, 0.88)',
                    borderColor: colors.border,
                    boxShadow: isDark
                      ? '0 8px 28px rgba(0, 0, 0, 0.5)'
                      : '0 8px 24px rgba(0, 0, 0, 0.12)',
                  }}
                >
                  <Loader2 size={16} color={GREEN} className="animate-spin shrink-0" />
                  <span className="text-[14px] font-semibold" style={{ color: colors.text }}>
                    {language === 'en' ? 'Analyzing area…' : 'Se analizează zona…'}
                  </span>
                  <div
                    className="h-[16px] w-[1px]"
                    style={{ backgroundColor: colors.border }}
                  />
                  <button
                    type="button"
                    onClick={cancelAnalyzing}
                    className="text-[13px] font-semibold transition-opacity active:opacity-60"
                    style={{ color: '#007AFF' }}
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            )}

            <CameraModal
              open={scanFlow.type === 'capturing'}
              language={language}
              onClose={() => setScanFlow({ type: 'idle' })}
              onScanResult={handleCameraScanResult}
            />

            <ResultSheetModal
              report={scanFlow.type === 'result' ? scanFlow.report : null}
              ecoScore={liveEcoScore}
              language={language}
              colors={colors}
              isDark={isDark}
              onClose={() => setScanFlow({ type: 'idle' })}
            />

            <NoDetectionSheetModal
              message={scanFlow.type === 'noDetection' ? scanFlow.message : null}
              language={language}
              colors={colors}
              isDark={isDark}
              onClose={() => setScanFlow({ type: 'idle' })}
            />
          </>
        )}

        <DetailSheets
          sheet={activeSheet}
          onClose={() => setActiveSheet(null)}
          language={language}
          onToggleLanguage={() => {
            const next: Language = language === 'ro' ? 'en' : 'ro';
            setLanguage(next);
            saveLanguageToStorage(next);
          }}
          appearance={appearance}
          onSelectAppearance={(next) => {
            setAppearance(next);
            saveAppearanceToStorage(next);
          }}
          colors={colors}
          isDark={isDark}
          reports={reports}
          availablePoints={availablePoints}
          notifications={notifications}
          onUpdateNotifications={(next) => {
            setNotifications(next);
            saveNotificationsToStorage(next);
          }}
          onDeleteReport={handleDeleteReport}
          onViewReportOnMap={(id) => {
            setMapFilter('mine');
            setFocusReportId(id);
            setTab('map');
          }}
          recoveryCodePreview={recoveryCodePreview}
          needsPasswordSetup={onboarded && !passwordHash}
          onSetLegacyPassword={
            onboarded && !passwordHash
              ? async (newPassword: string) => {
                  const recCode = generateRecoveryCode();
                  const [pwHash, recHash] = await Promise.all([
                    hashSecretPBKDF2(newPassword),
                    hashSecretPBKDF2(recCode),
                  ]);
                  setPasswordHash(pwHash);
                  setRecoveryCodeHash(recHash);
                  setRecoveryCodePreview(recCode);

                  const updatedProfile = {
                    firstName: name || activeUsername,
                    username: activeUsername,
                    passwordHash: pwHash,
                    recoveryCodeHash: recHash,
                    recoveryCodePreview: recCode,
                    avatarDataUrl,
                    language,
                    bonusPoints,
                    createdAt: Date.now(),
                  };
                  saveProfileToStorage(updatedProfile);
                  saveAccountToVault({
                    username: activeUsername,
                    displayName: name || activeUsername,
                    passwordHash: pwHash,
                    recoveryCodeHash: recHash,
                    recoveryCodePreview: recCode,
                    availablePoints,
                    bonusPoints,
                    updatedAt: Date.now(),
                  });
                  if (cloudKitConfig.enabled && activeUsername) {
                    await upgradeLegacyAccountCredentials(cloudKitConfig, {
                      username: activeUsername,
                      displayName: name || activeUsername,
                      passwordHash: pwHash,
                      recoveryCodeHash: recHash,
                      score: availablePoints,
                    }).catch(() => {});
                  }
                }
              : undefined
          }
          onCopyTransferToken={
            onboarded && passwordHash
              ? async () => {
                  try {
                    const token = await createOfflineTransferToken({
                      username: activeUsername,
                      displayName: name || activeUsername,
                      passwordHash,
                      recoveryCodeHash,
                      availablePoints,
                      redemptions,
                    });
                    await navigator.clipboard?.writeText(token);
                    return true;
                  } catch {
                    return false;
                  }
                }
              : undefined
          }
          onDeleteAccount={
            onboarded
              ? () => {
                  setDialog({
                    title: t.delete,
                    message: t.deleteConfirm,
                    actions: [
                      {
                        label: t.delete,
                        variant: 'destructive',
                        onPress: () => {
                          deleteAccountFromVault(activeUsername);
                          clearAllBlobStorage();
                          removePasskey();
                          setBonusPoints(0);
                          setAuthenticated(false);
                          setOnboarded(false);
                          setReports([]);
                          setName('');
                          setUsername('');
                          setPasswordHash(undefined);
                          setRecoveryCodeHash(undefined);
                          setRecoveryCodePreview(undefined);
                          setAvatarDataUrl(undefined);
                          setTab('scan');
                        },
                      },
                      { label: t.cancel, variant: 'cancel' },
                    ],
                  });
                }
              : undefined
          }
        />

        <AppDialog
          dialog={dialog}
          onClose={() => setDialog(null)}
          colors={colors}
          isDark={isDark}
        />
      </div>
    </div>
  );
}
