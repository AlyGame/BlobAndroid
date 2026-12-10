import React, { useEffect, useState } from 'react';
import { copy, GREEN } from './copy';
import type {
  Appearance,
  CloudKitConfig,
  CloudSyncState,
  DialogConfig,
  Language,
  MapFilter,
  NotificationSettings,
  Report,
  Tab,
  ThemeColors,
  WasteCategory,
} from './types';
import {
  clearAllBlobStorage,
  COMMUNITY_DEMO_REPORTS,
  createDemoUserReports,
  DEMO_PROFILE_DEFAULTS,
  fetchCommunityReportsFromCloudKit,
  hashPassword,
  loadCloudKitConfig,
  loadPersistedState,
  saveAppearanceToStorage,
  saveCloudKitConfig,
  saveLanguageToStorage,
  saveNotificationsToStorage,
  saveProfileToStorage,
  saveReportsToStorage,
  signOutBlobStorage,
  syncProfileToCloudKit,
  syncReportToCloudKit,
  testCloudKitConnection,
} from './services/cloudkit';
import { Onboarding } from './components/Onboarding';
import { ScanView } from './components/ScanView';
import { MapView } from './components/MapView';
import { ProfileView } from './components/ProfileView';
import { CameraModal } from './components/CameraModal';
import { ResultSheetModal } from './components/ResultSheetModal';
import { AppDialog } from './components/AppDialog';
import {
  CloudKitAndDetailSheets,
  type ActiveSheet,
} from './components/CloudKitAndDetailSheets';
import {
  FilledMapIcon,
  FilledPersonIcon,
  ViewfinderIcon,
} from './components/BlobIcons';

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
  const [communityReports, setCommunityReports] = useState<Report[]>(COMMUNITY_DEMO_REPORTS);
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

  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  const [tab, setTab] = useState<Tab>('scan');
  const [mapFilter, setMapFilter] = useState<MapFilter>('mine');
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

  const isDark =
    appearance === 'dark' || (appearance === 'automatic' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Sync community reports from CloudKit if enabled
  useEffect(() => {
    if (!cloudKitConfig.enabled) return;
    let cancelled = false;
    setSyncState('connecting');
    fetchCommunityReportsFromCloudKit(cloudKitConfig)
      .then((fetched) => {
        if (cancelled) return;
        if (fetched.length > 0) {
          setCommunityReports(fetched);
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

  const t = copy[language];

  const colors: ThemeColors = isDark
    ? {
        bg: '#0D0E0D',
        surface: '#1C1C1E',
        surfaceSecondary: '#2C2C2E',
        text: '#F5F5F7',
        secondary: '#98989F',
        border: 'rgba(255, 255, 255, 0.12)',
        nav: 'rgba(28, 28, 30, 0.84)',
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

  const finishOnboarding = async (rawPassword: string, includeDemoData: boolean) => {
    const cleanName = name.trim() || DEMO_PROFILE_DEFAULTS.firstName;
    const cleanUser =
      username.trim().toLowerCase().replace(/^@/, '') || DEMO_PROFILE_DEFAULTS.username;
    const hash = await hashPassword(rawPassword || 'demo-blob');

    const profile = {
      firstName: cleanName,
      username: cleanUser,
      passwordHash: hash,
      avatarDataUrl,
      language,
      createdAt: Date.now(),
    };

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
    setPasswordHash(hash);
    setOnboarded(true);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      syncProfileToCloudKit(cloudKitConfig, profile)
        .then(() => setSyncState('synced'))
        .catch(() => setSyncState('error'));
    }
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
      photoDataUrl: payload.photoDataUrl,
      ownerUsername: username || 'blob',
    };

    const updated = [newReport, ...reports];
    setReports(updated);
    saveReportsToStorage(updated);
    setPendingCapture(null);

    if (cloudKitConfig.enabled) {
      setSyncState('connecting');
      try {
        const recName = await syncReportToCloudKit(cloudKitConfig, newReport);
        if (recName) {
          const withRecord = updated.map((r) =>
            r.id === newReport.id ? { ...r, cloudKitRecordName: recName } : r
          );
          setReports(withRecord);
          saveReportsToStorage(withRecord);
        }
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
      const community = await fetchCommunityReportsFromCloudKit(cloudKitConfig);
      if (community.length > 0) setCommunityReports(community);
      setSyncState('synced');
      showAlert('Blob', t.cloudkitConnected);
    } catch (err) {
      setSyncState('error');
      showAlert('CloudKit', err instanceof Error ? err.message : 'Sync failed');
    }
  };

  const activeTabIndex = tab === 'scan' ? 0 : tab === 'map' ? 1 : 2;

  return (
    <div
      className="flex h-[100dvh] w-full justify-center overflow-hidden"
      style={{
        backgroundColor: isDark ? '#050505' : '#E5E5EA',
      }}
    >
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
              finish={finishOnboarding}
              colors={colors}
              isDark={isDark}
              onOpenCloudKitSetup={() => setActiveSheet('cloudkit')}
            />
          </div>
        ) : (
          <>
            <main className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto">
              {tab === 'scan' && (
                <ScanView
                  name={name}
                  username={username}
                  language={language}
                  reports={reports}
                  colors={colors}
                  isDark={isDark}
                  onOpenCamera={() => setCameraOpen(true)}
                  onOpenZones={() => setActiveSheet('zones')}
                  onOpenTrend={() => setActiveSheet('trend')}
                  onShowPoints={() => setActiveSheet('points')}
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

              {tab === 'profile' && (
                <ProfileView
                  name={name}
                  username={username}
                  avatarDataUrl={avatarDataUrl}
                  language={language}
                  reports={reports}
                  appearance={appearance}
                  colors={colors}
                  isDark={isDark}
                  onUpdateAvatar={handleUpdateAvatar}
                  onChooseAppearance={() => {
                    setDialog({
                      title: t.appearanceOptions,
                      actions: [
                        {
                          label: t.automatic,
                          onPress: () => {
                            setAppearance('automatic');
                            saveAppearanceToStorage('automatic');
                          },
                        },
                        {
                          label: t.light,
                          onPress: () => {
                            setAppearance('light');
                            saveAppearanceToStorage('light');
                          },
                        },
                        {
                          label: t.dark,
                          onPress: () => {
                            setAppearance('dark');
                            saveAppearanceToStorage('dark');
                          },
                        },
                        { label: t.cancel, variant: 'cancel' },
                      ],
                    });
                  }}
                  onOpenNotifications={() => setActiveSheet('notifications')}
                  onOpenPrivacy={() => setActiveSheet('cloudkit')}
                  onOpenHelp={() => setActiveSheet('help')}
                  onSignOut={() => {
                    setDialog({
                      title: t.signOut,
                      message: t.signOutConfirm,
                      actions: [
                        {
                          label: t.signOut,
                          variant: 'destructive',
                          onPress: () => {
                            signOutBlobStorage();
                            setOnboarded(false);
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

            {/* Floating Liquid Glass Capsule Tab Bar (Exact match to iOS Screenshots 1, 2, 4) */}
            <nav
              aria-label="Primary"
              className="pointer-events-none absolute right-0 bottom-[18px] left-0 z-[1000] flex justify-center px-[36px]"
            >
              <div
                className="pointer-events-auto relative flex h-[64px] w-full max-w-[320px] items-center rounded-full p-[5px] shadow-[0_10px_32px_rgba(0,0,0,0.12)] backdrop-blur-2xl"
                style={{
                  backgroundColor: colors.nav,
                  border: isDark
                    ? '1px solid rgba(255, 255, 255, 0.14)'
                    : '1px solid rgba(255, 255, 255, 0.92)',
                }}
              >
                {/* Sliding Spring Active Pill */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[5px] bottom-[5px] left-[5px] rounded-full"
                  style={{
                    width: 'calc((100% - 10px) / 3)',
                    backgroundColor: isDark
                      ? 'rgba(255, 255, 255, 0.12)'
                      : 'rgba(120, 120, 128, 0.13)',
                    transform: `translateX(${activeTabIndex * 100}%)`,
                    transition: 'transform 320ms cubic-bezier(0.34, 1.4, 0.64, 1)',
                  }}
                />

                {(
                  [
                    ['scan', ViewfinderIcon, t.scan],
                    ['map', FilledMapIcon, t.map],
                    ['profile', FilledPersonIcon, t.profileTab],
                  ] as const
                ).map(([key, Icon, label]) => {
                  const selected = tab === key;
                  const fgColor = selected ? GREEN : colors.text;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-label={label}
                      onClick={() => {
                        setFocusReportId(null);
                        setTab(key);
                      }}
                      className="relative z-10 flex h-full flex-1 flex-col items-center justify-center gap-[2px] rounded-full transition-transform active:scale-95"
                    >
                      <Icon size={21} color={fgColor} />
                      <span
                        className="text-[11px] leading-none font-semibold tracking-[-0.1px]"
                        style={{ color: fgColor }}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>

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

        <CloudKitAndDetailSheets
          sheet={activeSheet}
          onClose={() => setActiveSheet(null)}
          language={language}
          onToggleLanguage={() => {
            const next: Language = language === 'ro' ? 'en' : 'ro';
            setLanguage(next);
            saveLanguageToStorage(next);
          }}
          colors={colors}
          isDark={isDark}
          reports={reports}
          notifications={notifications}
          onUpdateNotifications={(next) => {
            setNotifications(next);
            saveNotificationsToStorage(next);
          }}
          cloudKitConfig={cloudKitConfig}
          syncState={syncState}
          onSaveCloudKit={handleSaveCloudKit}
          onSyncNow={handleSyncNow}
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
