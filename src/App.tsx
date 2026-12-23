import React, { useEffect, useMemo, useState } from 'react';
import { Building2 } from 'lucide-react';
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
  WasteCategory,
} from './types';
import {
  clearAllBlobStorage,
  clearPortalSession,
  createDemoUserReports,
  deleteReportFromCloudKit,
  deleteRewardFromCloudKit,
  DEMO_PROFILE_DEFAULTS,
  fetchCommunityReportsFromCloudKit,
  fetchRewardsFromCloudKit,
  loadCloudKitConfig,
  loadPartnersFromStorage,
  loadPersistedState,
  loadPortalSession,
  loadRewardsFromStorage,
  loadRedemptionsFromStorage,
  saveAppearanceToStorage,
  saveCloudKitConfig,
  saveCommunityReportsToStorage,
  saveLanguageToStorage,
  saveNotificationsToStorage,
  savePartnersToStorage,
  saveProfileToStorage,
  saveRedemptionsToStorage,
  saveReportsToStorage,
  saveRewardsToStorage,
  signOutBlobStorage,
  signOutCloudKit,
  syncPartnerToCloudKit,
  syncProfileToCloudKit,
  syncRedemptionToCloudKit,
  syncReportToCloudKit,
  syncRewardToCloudKit,
  testCloudKitConnection,
  validateUsernameFormat,
  initializeCloudKitAuth,
  hashPassword,
  checkUsernameStatus,
  saveUsernameOwnerToken,
} from './services/cloudkit';
import {
  createServerReward,
  deleteServerReward,
  deleteAdminPartner,
  fetchAdminPartners,
  fetchCurrentPortalSession,
  fetchServerRewards,
  isBackendApiAvailable,
  logoutPortalSession,
  loginUsernameViaServer,
  updateAdminPartnerStatus,
  updateServerReward,
} from './services/authApi';
import { Onboarding } from './components/Onboarding';
import { ScanView } from './components/ScanView';
import { MapView } from './components/MapView';
import { RewardsView } from './components/RewardsView';
import { ProfileView } from './components/ProfileView';
import { CameraModal } from './components/CameraModal';
import { evaluateZoneScan, type DetectionItem, type ZoneScanEvaluation } from './utils/zoneScoring';
import { ResultSheetModal } from './components/ResultSheetModal';
import { AppDialog } from './components/AppDialog';
import {
  DetailSheets,
  type ActiveSheet,
} from './components/DetailSheets';
import { PortalAuthView } from './components/PortalAuthView';
import { PartnerDashboard } from './components/PartnerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { CloudKitRequiredView } from './components/CloudKitRequiredView';
import { getAppPlatform, isAndroidDevice, isIOSDevice, isNativeCapacitor } from './utils/platform';
import { hasActiveModalOverlay } from './utils/modalOverlay';
import { getDevicePosition } from './services/nativeLocation';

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

async function getCurrentLocation(language: Language): Promise<{ lat: number; lng: number; text: string }> {
  const fallback =
    language === 'ro'
      ? { lat: 44.4362, lng: 26.0911, text: '44.436, 26.091' }
      : { lat: 37.7852, lng: -122.4081, text: '37.785, -122.408' };
  try {
    const pos = await getDevicePosition(2500);
    const lat = pos.latitude;
    const lng = pos.longitude;
    return {
      lat,
      lng,
      text: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
    };
  } catch {
    return fallback;
  }
}

export default function App() {
  const initial = loadPersistedState();

  const [onboarded, setOnboarded] = useState<boolean>(initial.onboarded);
  const [name, setName] = useState<string>(initial.profile?.firstName ?? '');
  const [username, setUsername] = useState<string>(initial.profile?.username ?? '');
  const [passwordHash, setPasswordHash] = useState<string>(
    initial.profile?.passwordHash ?? ''
  );
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | undefined>(
    initial.profile?.avatarDataUrl
  );
  const [language, setLanguage] = useState<Language>(initial.language);
  const [reports, setReports] = useState<Report[]>(initial.reports);
  const [communityReports, setCommunityReports] = useState<Report[]>(initial.communityReports);
  const [appearance, setAppearance] = useState<Appearance>('dark');
  const [notifications, setNotifications] = useState<NotificationSettings>(
    initial.notifications
  );
  const [cloudKitConfig, setCloudKitConfig] = useState<CloudKitConfig>(() =>
    loadCloudKitConfig()
  );
  const [syncState, setSyncState] = useState<CloudSyncState>(() =>
    loadCloudKitConfig().enabled ? 'connecting' : 'local'
  );
  const [cloudKitRetryTick, setCloudKitRetryTick] = useState(0);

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

  const [tab, setTab] = useState<Tab>(() => getInitialTab());
  const isNativeIOS = useMemo(() => isIOSDevice() && isNativeCapacitor(), []);
  const [hasOpenModal, setHasOpenModal] = useState<boolean>(() => hasActiveModalOverlay());

  useEffect(() => {
    const onModalChange = (e: Event) => {
      const detail = (e as CustomEvent<{ hasOpenModal?: boolean }>).detail;
      setHasOpenModal(Boolean(detail?.hasOpenModal));
    };
    window.addEventListener('blob-modal-overlay-change', onModalChange);
    return () => window.removeEventListener('blob-modal-overlay-change', onModalChange);
  }, []);

  useEffect(() => {
    if (!isBackendApiAvailable() || !portalActive || portalSession) return;
    void fetchCurrentPortalSession()
      .then((session) => {
        if (session) setPortalSession(session);
      })
      .catch(() => {});
  }, [portalActive, portalSession]);

  useEffect(() => {
    if (!isNativeIOS) return;
    const onNativeTab = (event: Event) => {
      const next = (event as CustomEvent<Tab>).detail;
      if (VALID_TABS.has(next)) {
        setFocusReportId(null);
        setTab(next);
      }
    };
    window.addEventListener('blob-native-tab-select', onNativeTab);
    return () => window.removeEventListener('blob-native-tab-select', onNativeTab);
  }, [isNativeIOS]);
  const [mapFilter, setMapFilter] = useState<MapFilter>('all');
  const [focusReportId, setFocusReportId] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pendingCapture, setPendingCapture] = useState<{
    score: number;
    photoDataUrl?: string;
    detections?: DetectionItem[];
    zoneEvaluation?: ZoneScanEvaluation;
    location?: { lat: number; lng: number; text: string };
  } | null>(null);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [scanUploadProgress, setScanUploadProgress] = useState(0);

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
    if (portalActive || !onboarded || typeof window === 'undefined') return;
    const targetHash = `#${tab}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
    }
  }, [tab, portalActive, onboarded]);

  const isDark = true;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', 'dark');
    root.setAttribute('data-platform', getAppPlatform());
    root.setAttribute('lang', language);
    root.classList.add('dark');
  }, [language]);

  // Sync community reports & partner rewards from Apple CloudKit JS when configured.
  // Poll internal backend rewards only when a backend API is available (Web or explicit apiBaseUrl).
  // Standalone Android and iOS builds run independently via direct Apple CloudKit without any internal backend.
  useEffect(() => {
    if (!isBackendApiAvailable()) return;
    let cancelled = false;
    let interval: number | null = null;
    const loadServerRewards = () => {
      void fetchServerRewards()
        .then((serverRewards) => {
          if (cancelled) return;
          setRewards((current) => {
            const merged = new Map(serverRewards.map((reward) => [reward.id, reward]));
            for (const reward of current) {
              if (!merged.has(reward.id)) merged.set(reward.id, reward);
            }
            const next = Array.from(merged.values()).sort(
              (a, b) => b.createdAt - a.createdAt
            );
            saveRewardsToStorage(next);
            return next;
          });
        })
        .catch((err) => {
          if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 404 && interval !== null) {
            window.clearInterval(interval);
            interval = null;
          }
        });
    };
    loadServerRewards();
    interval = window.setInterval(loadServerRewards, 5000);
    return () => {
      cancelled = true;
      if (interval !== null) window.clearInterval(interval);
    };
  }, [cloudKitRetryTick]);

  useEffect(() => {
    if (!cloudKitConfig.enabled) {
      setSyncState('local');
      return;
    }
    let cancelled = false;
    setSyncState('connecting');
    Promise.all([
      fetchCommunityReportsFromCloudKit(cloudKitConfig),
      fetchRewardsFromCloudKit(cloudKitConfig),
    ])
      .then(([fetchedReports, fetchedRewards]) => {
        if (cancelled) return;
        setCommunityReports(fetchedReports);
        saveCommunityReportsToStorage(fetchedReports);
        setRewards((current) => {
          const merged = new Map(current.map((reward) => [reward.id, reward]));
          for (const reward of fetchedRewards) {
            const local = merged.get(reward.id);
            merged.set(reward.id, {
              ...reward,
              photoDataUrl: local?.photoDataUrl || reward.photoDataUrl,
              photoUrl: reward.photoUrl || local?.photoUrl,
            });
          }
          const next = Array.from(merged.values()).sort(
            (a, b) => b.createdAt - a.createdAt
          );
          saveRewardsToStorage(next);
          return next;
        });
        setSyncState('synced');
      })
      .catch((err) => {
        console.warn('[Blob CloudKit] Sync failed:', err);
        if (!cancelled) setSyncState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [cloudKitConfig, cloudKitRetryTick]);

  useEffect(() => {
    if (!cloudKitConfig.enabled) return;

    let stopped = false;
    let running = false;

    const reconnectAutomatically = async () => {
      if (stopped || running || document.visibilityState === 'hidden') return;
      running = true;
      try {
        const auth = await initializeCloudKitAuth(cloudKitConfig);
        if (!auth.authenticated) {
          return;
        }
        await testCloudKitConnection(cloudKitConfig);
        setCloudKitRetryTick((tick) => tick + 1);
      } catch {
        // Keep current public sync state when optional interactive auth fails.
      } finally {
        running = false;
      }
    };

    void reconnectAutomatically();
    const interval = window.setInterval(reconnectAutomatically, 10_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reconnectAutomatically();
    };
    window.addEventListener('online', reconnectAutomatically);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      window.clearInterval(interval);
      window.removeEventListener('online', reconnectAutomatically);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [cloudKitConfig]);

  const handleRetryCloudKit = () => {
    const refreshed = loadCloudKitConfig();
    setCloudKitConfig(refreshed);
    setCloudKitRetryTick((n) => n + 1);
  };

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

  const isNativeMapActive = isNativeIOS && onboarded && !portalActive && tab === 'map';

  useEffect(() => {
    if (!isNativeIOS) return;
    const root = document.documentElement;
    root.classList.toggle('blob-native-map-active', isNativeMapActive);
    return () => {
      root.classList.remove('blob-native-map-active');
    };
  }, [isNativeIOS, isNativeMapActive]);

  useEffect(() => {
    if (!isNativeIOS) return;
    const modalOpen = Boolean(
      activeSheet ||
      cameraOpen ||
      pendingCapture ||
      dialog ||
      hasOpenModal
    );
    const ready = !portalActive && cloudKitConfig.enabled && syncState === 'synced';
    window.dispatchEvent(
      new CustomEvent('blob-tab-sync', {
        detail: {
          tab,
          onboarded,
          modalOpen,
          visible: ready && onboarded && !modalOpen,
          labels: [t.scan, t.map, t.rewardsTab, t.profileTab],
        },
      })
    );
  }, [
    isNativeIOS,
    portalActive,
    cloudKitConfig.enabled,
    syncState,
    onboarded,
    tab,
    activeSheet,
    cameraOpen,
    pendingCapture,
    dialog,
    hasOpenModal,
    t.scan,
    t.map,
    t.rewardsTab,
    t.profileTab,
  ]);

  const colors: ThemeColors = {
    bg: '#000000',
    surface: '#171719',
    surfaceSecondary: '#242426',
    text: '#FFFFFF',
    secondary: '#8E8E93',
    border: 'rgba(255, 255, 255, 0.08)',
    nav: 'rgba(24, 24, 28, 0.80)',
  };

  const showAlert = (title: string, message?: string) => {
    setDialog({
      title,
      message,
      actions: [{ label: 'OK', variant: 'primary' }],
    });
  };

  const activeUsername = username || DEMO_PROFILE_DEFAULTS.username;
  const legacyPoints = useMemo(() => {
    const winVal =
      typeof window !== 'undefined'
        ? Number((window as unknown as { __blobLegacyUserPoints?: number }).__blobLegacyUserPoints || 0)
        : 0;
    const storedVal = (() => {
      try {
        return Number(localStorage.getItem('blob:legacy_user_points') || 0);
      } catch {
        return 0;
      }
    })();
    const resolved = Math.max(
      Number.isFinite(winVal) ? winVal : 0,
      Number.isFinite(storedVal) ? storedVal : 0
    );
    if (resolved > 0) {
      try {
        localStorage.setItem('blob:legacy_user_points', String(resolved));
      } catch {
        // ignore storage errors
      }
    }
    return resolved;
  }, [reports.length]);

  // Preserve original points from BlobIOS and existing pre-migration reports (pointsEarned ?? 10).
  const totalReportPoints = useMemo(
    () => reports.reduce((sum, r) => sum + (typeof r.pointsEarned === 'number' ? r.pointsEarned : 10), 0),
    [reports]
  );
  const earnedPoints = Math.max(legacyPoints, totalReportPoints);
  const userRedemptions = useMemo(
    () => redemptions.filter((r) => r.username === activeUsername),
    [redemptions, activeUsername]
  );
  const spentPoints = useMemo(
    () => userRedemptions.reduce((sum, r) => sum + r.pointsCost, 0),
    [userRedemptions]
  );
  const availablePoints = Math.max(0, earnedPoints - spentPoints);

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

  const finishOnboarding = async (_rawPassword: string, includeDemoData: boolean) => {
    const cleanName = name.trim() || DEMO_PROFILE_DEFAULTS.firstName;
    const validation = validateUsernameFormat(username);
    if (!validation.valid) {
      showAlert(
        'Blob',
        language === 'ro'
          ? 'Folosește doar litere mici (a-z), cifre (0-9), underscore (_) și punct (.), 3–20 caractere, fără spații.'
          : 'Use only lowercase letters (a-z), numbers (0-9), underscore (_), and dot (.), 3–20 characters, no spaces.'
      );
      return;
    }
    const cleanUser = validation.username;
    const passwordHash = await hashPassword(_rawPassword);

    if (isBackendApiAvailable()) {
      const status = await checkUsernameStatus(cloudKitConfig, cleanUser);
      if (status.status === 'takenByOther') {
        try {
          const login = await loginUsernameViaServer({
            username: cleanUser,
            passwordHash,
          });
          saveUsernameOwnerToken(login.ownerToken);
          const profile = {
            firstName: login.displayName,
            username: login.username,
            passwordHash,
            avatarDataUrl,
            language,
            createdAt: Date.now(),
          };
          saveProfileToStorage(profile);
          setName(profile.firstName);
          setUsername(profile.username);
          setPasswordHash(passwordHash);
          setOnboarded(true);
          return;
        } catch (err) {
          showAlert(
            'Blob',
            err instanceof Error
              ? err.message
              : language === 'ro'
                ? 'Utilizatorul sau parola sunt incorecte.'
                : 'Incorrect username or password.'
          );
          return;
        }
      }
    }

    const profile = {
      firstName: cleanName,
      username: cleanUser,
      passwordHash,
      avatarDataUrl,
      language,
      createdAt: Date.now(),
    };

    // The username identity is claimed in Apple CloudKit before onboarding completes.
    try {
      if (cloudKitConfig.enabled) setSyncState('connecting');
      await syncProfileToCloudKit(cloudKitConfig, profile);
      if (cloudKitConfig.enabled) setSyncState('synced');
    } catch (err) {
      if (cloudKitConfig.enabled) setSyncState('error');
      showAlert(
        'Blob',
        err instanceof Error
          ? err.message
          : language === 'ro'
            ? 'Acest nume de utilizator nu este disponibil.'
            : 'This username is not available.'
      );
      return;
    }

    if (includeDemoData && reports.length === 0) {
      const seeded = createDemoUserReports(language, cleanUser);
      setReports(seeded);
      saveReportsToStorage(seeded);
    } else if (!includeDemoData && reports.every((r) => r.id.startsWith('demo-user-'))) {
      setReports([]);
      saveReportsToStorage([]);
    }

    saveProfileToStorage(profile);
    setName(cleanName);
    setUsername(cleanUser);
    setPasswordHash(passwordHash);
    setOnboarded(true);
  };

  const handleUpdateAvatar = (dataUrl: string) => {
    setAvatarDataUrl(dataUrl);
    saveProfileToStorage({
      firstName: name,
      username,
      passwordHash,
      avatarDataUrl: dataUrl,
      language,
      createdAt: Date.now(),
    });
  };

  const handleSaveReport = async (payload: {
    score: number;
    category: WasteCategory;
    title: string;
    photoDataUrl?: string;
    detections?: DetectionItem[];
  }) => {
    const loc = pendingCapture?.location ?? await getCurrentLocation(language);
    const allReports = [...reports, ...communityReports];
    const hasUsedMotivationBonus = (() => {
      try {
        return localStorage.getItem('blob:motivation_bonus_used') === '1';
      } catch {
        return false;
      }
    })();

    const zoneEval = evaluateZoneScan({
      lat: loc.lat,
      lng: loc.lng,
      detections: payload.detections ?? pendingCapture?.detections ?? [],
      reports: allReports,
      userReports: reports,
      hasUsedMotivationBonus,
      language,
    });

    // Block anti-spam (max 3 reports / 4 min) or already-reported/saturated zones (> 20 reports)
    if (!zoneEval.canSave) {
      setPendingCapture(null);
      showAlert(zoneEval.title, zoneEval.description);
      return;
    }

    if (zoneEval.isMotivationBonus) {
      try {
        localStorage.setItem('blob:motivation_bonus_used', '1');
      } catch {
        // ignore storage errors
      }
    }

    const now = Date.now();
    const newReport: Report = {
      id: `${now}`,
      score: payload.score,
      title: payload.title,
      date: new Date(now).toLocaleDateString(language === 'ro' ? 'ro-RO' : 'en-GB'),
      timestamp: now,
      place: loc.text,
      lat: loc.lat,
      lng: loc.lng,
      category: payload.category,
      status: 'reported',
      photoDataUrl: payload.photoDataUrl,
      ownerUsername: username || 'blob',
      pointsEarned: zoneEval.points,
    };

    const updated = [newReport, ...reports];
    setReports(updated);
    saveReportsToStorage(updated);
    setMapFilter('all');
    setFocusReportId(newReport.id);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      setScanUploadProgress(10);
      await new Promise((resolve) => window.setTimeout(resolve, 120));
      setScanUploadProgress(70);
      try {
        const recName = await syncReportToCloudKit(cloudKitConfig, newReport);
        if (recName) {
          const withRecord = updated.map((r) =>
            r.id === newReport.id ? { ...r, cloudKitRecordName: recName } : r
          );
          setReports(withRecord);
          saveReportsToStorage(withRecord);
        }
        setScanUploadProgress(100);
        setSyncState('synced');
        await new Promise((resolve) => window.setTimeout(resolve, 350));
        setPendingCapture(null);
        setScanUploadProgress(0);
        showAlert('Blob', t.savedCloudKit);
        return;
      } catch {
        setSyncState('error');
        setScanUploadProgress(100);
      }
    }

    setPendingCapture(null);
    setScanUploadProgress(0);
    showAlert('Blob', t.saved);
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
        const recName = await syncRedemptionToCloudKit(cloudKitConfig, voucher);
        if (recName) {
          const withRec = nextRedemptions.map((item) =>
            item.id === voucher.id ? { ...item, cloudKitRecordName: recName } : item
          );
          setRedemptions(withRec);
          saveRedemptionsToStorage(withRec);
        }
        await syncRewardToCloudKit(cloudKitConfig, updatedReward);
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }

    return voucher;
  };

  // --- Portal & Role Management Handlers ---

  const handlePortalAuthenticated = (session: PortalSession, partner?: PartnerAccount) => {
    setPortalSession(session);
    if (partner) {
      setPartners((prev) => {
        const without = prev.filter((p) => p.id !== partner.id);
        return [partner, ...without];
      });
    }
    if (session.role === 'admin') {
      void fetchAdminPartners()
        .then((serverPartners) => {
          setPartners(serverPartners);
          savePartnersToStorage(serverPartners);
        })
        .catch(() => {
          // Keep current list on transient fetch error
        });
    }
  };

  const handlePortalSignOut = () => {
    clearPortalSession();
    setPortalSession(null);
    void logoutPortalSession();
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

    try {
      await createServerReward(created);
    } catch (error) {
      showAlert(
        'Blob',
        error instanceof Error ? error.message : 'The reward could not be saved on the server.'
      );
      return;
    }

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        const recName = await syncRewardToCloudKit(cloudKitConfig, created);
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

    try {
      await updateServerReward(updated);
    } catch (error) {
      showAlert(
        'Blob',
        error instanceof Error ? error.message : 'The reward could not be updated on the server.'
      );
      return;
    }

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        await syncRewardToCloudKit(cloudKitConfig, updated);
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

    try {
      await deleteServerReward(rewardId);
    } catch (error) {
      showAlert(
        'Blob',
        error instanceof Error ? error.message : 'The reward could not be deleted on the server.'
      );
    }

    if (cloudKitConfig.enabled && target?.cloudKitRecordName) {
      setSyncState('connecting');
      try {
        await deleteRewardFromCloudKit(cloudKitConfig, target.cloudKitRecordName);
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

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

    let updatedTarget: Report | undefined;
    if (reports.some((r) => r.id === reportId)) {
      const nextReports = applyUpdate(reports);
      setReports(nextReports);
      saveReportsToStorage(nextReports);
      updatedTarget = nextReports.find((r) => r.id === reportId);
    }
    if (communityReports.some((r) => r.id === reportId)) {
      const nextCommunity = applyUpdate(communityReports);
      setCommunityReports(nextCommunity);
      saveCommunityReportsToStorage(nextCommunity);
      updatedTarget = nextCommunity.find((r) => r.id === reportId) || updatedTarget;
    }

    if (cloudKitConfig.enabled && updatedTarget) {
      setSyncState('connecting');
      try {
        await syncReportToCloudKit(cloudKitConfig, updatedTarget);
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  const removeReportsLocally = (ids: Set<string>) => {
    setReports((prev) => {
      const next = prev.filter((r) => !ids.has(r.id));
      saveReportsToStorage(next);
      return next;
    });
    setCommunityReports((prev) => {
      const next = prev.filter((r) => !ids.has(r.id));
      saveCommunityReportsToStorage(next);
      return next;
    });
  };

  const handleDeleteReportAdmin = async (reportId: string) => {
    const target = [...reports, ...communityReports].find((r) => r.id === reportId);
    if (!target) throw new Error('Raportarea nu mai este disponibilă.');
    if (cloudKitConfig.enabled && target.cloudKitRecordName) {
      setSyncState('connecting');
      try {
        await deleteReportFromCloudKit(cloudKitConfig, target.cloudKitRecordName);
        setSyncState('synced');
      } catch (error) {
        console.error('[Blob delete] Single report failed', {
          reportId,
          recordName: target.cloudKitRecordName,
          environment: cloudKitConfig.environment,
          error: error instanceof Error ? error.message : String(error),
        });
        setSyncState('error');
        throw error;
      }
    }
    removeReportsLocally(new Set([reportId]));
  };

  const handleDeleteReportsAdminBatch = async (reportIds: string[]) => {
    const deleted = new Set<string>();
    const failed: string[] = [];
    const targets = new Map([...reports, ...communityReports].map((r) => [r.id, r]));
    console.info('[Blob delete] Batch started', {
      count: new Set(reportIds).size,
      cloudKitEnabled: cloudKitConfig.enabled,
      environment: cloudKitConfig.environment,
    });
    if (cloudKitConfig.enabled) setSyncState('connecting');
    for (const id of new Set(reportIds)) {
      const target = targets.get(id);
      if (!target) {
        console.error('[Blob delete] Report not found', { reportId: id });
        failed.push(id);
        continue;
      }
      try {
        if (cloudKitConfig.enabled && target.cloudKitRecordName) {
          await deleteReportFromCloudKit(cloudKitConfig, target.cloudKitRecordName);
        }
        deleted.add(id);
        console.info('[Blob delete] Report deleted', {
          reportId: id,
          recordName: target.cloudKitRecordName ?? null,
          localOnly: !cloudKitConfig.enabled || !target.cloudKitRecordName,
        });
      } catch (error) {
        failed.push(id);
        console.error('[Blob delete] Report failed', {
          reportId: id,
          recordName: target.cloudKitRecordName ?? null,
          environment: cloudKitConfig.environment,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    console.info('[Blob delete] Batch finished', { deleted: deleted.size, failed: failed.length, failedIds: failed });
    removeReportsLocally(deleted);
    if (cloudKitConfig.enabled) setSyncState(failed.length ? 'error' : 'synced');
    if (failed.length) {
      throw new Error(`Șterse: ${deleted.size}. Eșuate: ${failed.length}.`);
    }
  };

  const handleUpdatePartnerStatus = async (partnerId: string, status: PartnerStatus) => {
    let updated: PartnerAccount | undefined;
    if (portalSession?.role === 'admin') {
      updated = await updateAdminPartnerStatus(partnerId, status);
    }
    const next = partners.map((p) => (p.id === partnerId ? updated ?? { ...p, status } : p));
    setPartners(next);
    savePartnersToStorage(next);

    const target = updated ?? next.find((p) => p.id === partnerId);
    if (cloudKitConfig.enabled && target) {
      setSyncState('connecting');
      try {
        await syncPartnerToCloudKit(cloudKitConfig, target);
        setSyncState('synced');
      } catch {
        setSyncState('error');
      }
    }
  };

  const handleDeletePartner = async (partnerId: string) => {
    if (portalSession?.role === 'admin') {
      await deleteAdminPartner(partnerId);
    }
    const nextPartners = partners.filter((p) => p.id !== partnerId);
    setPartners(nextPartners);
    savePartnersToStorage(nextPartners);

    const nextRewards = rewards.filter((r) => r.partnerId !== partnerId);
    setRewards(nextRewards);
    saveRewardsToStorage(nextRewards);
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
      if (onboarded) {
        await syncProfileToCloudKit(cfg, {
          firstName: name,
          username,
          passwordHash,
          language,
          createdAt: Date.now(),
        }).catch(() => {});
        for (const rep of reports.slice(0, 10)) {
          await syncReportToCloudKit(cfg, rep).catch(() => {});
        }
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
      for (const rep of reports.slice(0, 10)) {
        await syncReportToCloudKit(cloudKitConfig, rep);
      }
      for (const partner of partners.slice(0, 10)) {
        await syncPartnerToCloudKit(cloudKitConfig, partner);
      }
      for (const reward of rewards.slice(0, 20)) {
        await syncRewardToCloudKit(cloudKitConfig, reward);
      }
      const community = await fetchCommunityReportsFromCloudKit(cloudKitConfig);
      setCommunityReports(community);
      saveCommunityReportsToStorage(community);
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
            onBackToApp={() => navigatePortal(false)}
            onAuthenticated={handlePortalAuthenticated}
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
            onDeleteReportsAdminBatch={handleDeleteReportsAdminBatch}
            onUpdatePartnerStatus={handleUpdatePartnerStatus}
            onDeletePartner={handleDeletePartner}
            onToggleRewardActive={handleToggleRewardActive}
            onSaveCloudKit={handleSaveCloudKit}
            onSyncNow={handleSyncNow}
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
        backgroundColor: isNativeMapActive ? 'transparent' : isDark ? '#000000' : '#E5E5EA',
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
        className="relative flex h-full w-full max-w-[440px] flex-col overflow-hidden"
        style={{ backgroundColor: isNativeMapActive ? 'transparent' : colors.bg }}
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
              finish={finishOnboarding}
              colors={colors}
              isDark={isDark}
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
                  onOpenCamera={() => setCameraOpen(true)}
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
                  onSignOut={() => {
                    setDialog({
                      title: t.signOut,
                      message: t.signOutConfirm,
                      actions: [
                        {
                          label: t.signOut,
                          variant: 'destructive',
                          onPress: () => {
                            void signOutCloudKit(cloudKitConfig).catch(() => {});
                            signOutBlobStorage();
                            setOnboarded(false);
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
                            clearAllBlobStorage();
                            setOnboarded(false);
                            setReports([]);
                            setName('');
                            setUsername('');
                            setPasswordHash('');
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

            {/* Lightweight sticky 4-tab bar on Android and iOS web builds.
                It avoids the Glisse tab-bar gesture implementation in mobile WebViews/Safari,
                where native iOS WKWebView may not deliver item changes reliably. */}
            {!isNativeIOS && (isAndroidDevice() || isIOSDevice()) && (
              <nav
                aria-label={language === 'ro' ? 'Navigare principală' : 'Primary navigation'}
                className="pointer-events-auto fixed bottom-0 left-0 right-0 z-[1100] flex items-center justify-around border-t"
                style={{
                  backgroundColor: isDark ? '#121214' : '#ffffff',
                  borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
                  paddingTop: '8px',
                  paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))',
                }}
              >
                {(
                  [
                    {
                      value: 'scan' as Tab,
                      label: t.scan,
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
                          <circle cx="12" cy="12" r="2.2" fill={tab === 'scan' ? 'currentColor' : 'none'} />
                        </svg>
                      ),
                    },
                    {
                      value: 'map' as Tab,
                      label: t.map,
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill={tab === 'map' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6z" />
                          <path d="M9 3v15M15 6v15" stroke={tab === 'map' ? (isDark ? '#121214' : '#ffffff') : 'currentColor'} strokeWidth={1.8} />
                        </svg>
                      ),
                    },
                    {
                      value: 'rewards' as Tab,
                      label: t.rewardsTab,
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="8" width="18" height="4" rx="1" fill={tab === 'rewards' ? 'currentColor' : 'none'} />
                          <path d="M12 8v13" />
                          <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" fill={tab === 'rewards' ? 'currentColor' : 'none'} fillOpacity={tab === 'rewards' ? 0.22 : 0} />
                          <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
                        </svg>
                      ),
                    },
                    {
                      value: 'profile' as Tab,
                      label: t.profileTab,
                      icon: (
                        <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill={tab === 'profile' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <circle cx="12" cy="8" r="4" />
                          <path d="M5 20a7 7 0 0 1 14 0" />
                        </svg>
                      ),
                    },
                  ]
                ).map((item) => {
                  const active = tab === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setFocusReportId(null);
                        setTab(item.value);
                      }}
                      className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-0.5 text-[11px] font-semibold active:opacity-70"
                      style={{
                        color: active ? (isDark ? '#30d158' : '#0b8f3a') : isDark ? 'rgba(245,245,247,0.72)' : 'rgba(24,24,27,0.62)',
                      }}
                    >
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            )}

            {/* Floating Glisse Liquid Glass 4-Tab Bar (Scan · Map · Rewards · Profile) — hidden on native iOS and Android */}
            {!isNativeIOS && !isAndroidDevice() && !isIOSDevice() && (
            <div className="blob-tabbar-dock">
              <TabBar
                aria-label={language === 'ro' ? 'Navigare principală' : 'Primary navigation'}
                className="blob-tab-bar"
                value={tab}
                onValueChange={(next) => {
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
            )}

            <CameraModal
              open={cameraOpen}
              language={language}
              onClose={() => setCameraOpen(false)}
              onCaptured={(capture) => {
                setCameraOpen(false);
                void (async () => {
                  const loc = await getCurrentLocation(language);
                  const hasUsedMotivationBonus = (() => {
                    try {
                      return localStorage.getItem('blob:motivation_bonus_used') === '1';
                    } catch {
                      return false;
                    }
                  })();
                  const zoneEvaluation = evaluateZoneScan({
                    lat: loc.lat,
                    lng: loc.lng,
                    detections: capture.detections,
                    reports: [...reports, ...communityReports],
                    userReports: reports,
                    hasUsedMotivationBonus,
                    language,
                  });
                  setPendingCapture({
                    ...capture,
                    zoneEvaluation,
                    location: loc,
                  });
                })();
              }}
            />

            <ResultSheetModal
              pendingCapture={pendingCapture}
              language={language}
              colors={colors}
              isDark={isDark}
              saving={scanUploadProgress > 0 && scanUploadProgress < 100}
              uploadProgress={scanUploadProgress}
              onSave={handleSaveReport}
              onClose={() => setPendingCapture(null)}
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
          onSelectAppearance={() => {
            setAppearance('dark');
            saveAppearanceToStorage('dark');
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
                          clearAllBlobStorage();
                          setOnboarded(false);
                          setReports([]);
                          setName('');
                          setUsername('');
                          setPasswordHash('');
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
