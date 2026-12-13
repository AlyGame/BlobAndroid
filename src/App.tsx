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
  deleteBusinessOfferFromCloudKit,
  deletePartnerFromCloudKit,
  DEMO_PROFILE_DEFAULTS,
  fetchBusinessOffersFromCloudKit,
  fetchOfferRedemptionsFromCloudKit,
  fetchPartnersFromCloudKit,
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
  uploadBusinessOfferToCloudKit,
} from './services/cloudkit';
import { removePasskey } from './services/passkey';
import { Onboarding, type OnboardingFinishPayload } from './components/Onboarding';
import { LoginView } from './components/LoginView';
import { ScanView } from './components/ScanView';
import { MapView } from './components/MapView';
import { RewardsView } from './components/RewardsView';
import { ProfileView } from './components/ProfileView';
import { CameraModal } from './components/CameraModal';
import { ResultSheetModal } from './components/ResultSheetModal';
import { AppDialog } from './components/AppDialog';
import {
  DetailSheets,
  type ActiveSheet,
} from './components/DetailSheets';
import { PortalAuthView } from './components/PortalAuthView';
import { PartnerDashboard } from './components/PartnerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { getAppPlatform, isNativeCapacitor } from './utils/platform';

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
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pendingCapture, setPendingCapture] = useState<{
    score: number;
    photoDataUrl?: string;
  } | null>(null);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);

  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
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
  const earnedPoints = reports.length * 10 + bonusPoints;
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

  const finishOnboarding = async (payload: OnboardingFinishPayload) => {
    const cleanName = payload.firstName.trim() || DEMO_PROFILE_DEFAULTS.firstName;
    const cleanUser =
      sanitizeUsername(payload.username) || DEMO_PROFILE_DEFAULTS.username;

    let nextBonusPoints = bonusPoints;
    if (payload.isLoginRecovery && payload.recoveredPoints !== undefined) {
      const scanPts = reports.length * 10;
      nextBonusPoints = Math.max(bonusPoints, payload.recoveredPoints - scanPts);
      setBonusPoints(nextBonusPoints);
      saveBonusPoints(nextBonusPoints);
    } else if (payload.referralCode && payload.referralCode !== cleanUser) {
      nextBonusPoints = bonusPoints + 5;
      setBonusPoints(nextBonusPoints);
      saveBonusPoints(nextBonusPoints);
    }

    const profile = {
      firstName: cleanName,
      username: cleanUser,
      avatarDataUrl,
      language,
      referredBy: payload.referralCode,
      bonusPoints: nextBonusPoints,
      createdAt: Date.now(),
    };

    saveProfileToStorage(profile);
    setName(cleanName);
    setUsername(cleanUser);
    setOnboarded(true);
    setAuthenticated(true);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        const totalScore = Math.max(0, reports.length * 10 + nextBonusPoints - spentPoints);
        await registerUserIdentityInCloudKit(cloudKitConfig, {
          username: cleanUser,
          displayName: cleanName,
          referredBy: payload.referralCode,
          score: totalScore,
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
      avatarDataUrl: dataUrl,
      language,
      bonusPoints,
      createdAt: Date.now(),
    });
  };

  // Scans stay strictly local on-device; only user score syncs to CloudKit UserIdentity
  const handleSaveReport = async (payload: {
    score: number;
    category: WasteCategory;
    title: string;
    photoDataUrl?: string;
  }) => {
    const loc = await getCurrentLocation(language);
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
      ownerUsername: activeUsername,
    };

    const updated = [newReport, ...reports];
    setReports(updated);
    saveReportsToStorage(updated);
    setPendingCapture(null);

    const nextAvailable = Math.max(0, updated.length * 10 + bonusPoints - spentPoints);
    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        await saveUserScoreToCloudKit(cloudKitConfig, activeUsername, nextAvailable);
        setSyncState('synced');
        showAlert('Blob', t.savedCloudKit);
        return;
      } catch {
        setSyncState('error');
      }
    }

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
              language={language}
              colors={colors}
              isDark={isDark}
              onSuccess={() => {
                setAuthenticatedInStorage(true);
                setAuthenticated(true);
              }}
              onSwitchAccount={() => {
                switchAccountStorage();
                removePasskey();
                setAuthenticated(false);
                setOnboarded(false);
                setName('');
                setUsername('');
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
                            clearAllBlobStorage();
                            removePasskey();
                            setBonusPoints(0);
                            setAuthenticated(false);
                            setOnboarded(false);
                            setReports([]);
                            setName('');
                            setUsername('');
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

            <CameraModal
              open={cameraOpen}
              language={language}
              onClose={() => setCameraOpen(false)}
              onCaptured={(capture) => {
                setCameraOpen(false);
                setPendingCapture(capture);
              }}
            />

            <ResultSheetModal
              pendingCapture={pendingCapture}
              language={language}
              colors={colors}
              isDark={isDark}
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
                          removePasskey();
                          setBonusPoints(0);
                          setAuthenticated(false);
                          setOnboarded(false);
                          setReports([]);
                          setName('');
                          setUsername('');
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
