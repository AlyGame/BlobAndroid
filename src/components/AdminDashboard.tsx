import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  NavigationControl,
  type StyleSpecification,
} from 'maplibre-gl';
import {
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Cloud,
  Eye,
  Gift,
  LogOut,
  MapPin,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Trash2,
} from 'lucide-react';
import { Button, Dialog, Input, Modal, SegmentedControl, Switch } from 'glisse';
import { copy, GREEN } from '../copy';
import type {
  CloudKitConfig,
  CloudSyncState,
  Language,
  PartnerAccount,
  PartnerStatus,
  PortalSession,
  Report,
  ReportStatus,
  Reward,
  ThemeColors,
} from '../types';
import { sanitizeImageUrl } from '../utils/image';
import { getAssetUrl } from '../utils/platform';

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';

const OSM_FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm', minzoom: 0, maxzoom: 19 }],
};

type Props = {
  session: PortalSession;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  allReports: Report[];
  partners: PartnerAccount[];
  rewards: Reward[];
  cloudKitConfig: CloudKitConfig;
  syncState: CloudSyncState;
  onUpdateReportStatus: (reportId: string, status: ReportStatus) => Promise<void>;
  onDeleteReportAdmin: (reportId: string) => Promise<void>;
  onUpdatePartnerStatus: (partnerId: string, status: PartnerStatus) => Promise<void>;
  onDeletePartner: (partnerId: string) => Promise<void>;
  onToggleRewardActive: (reward: Reward) => Promise<void>;
  onSaveCloudKit: (cfg: CloudKitConfig) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onSignOut: () => void;
  onBackToApp: () => void;
  onToggleTheme?: () => void;
};

type AdminSection = 'zones' | 'partners' | 'rewards' | 'cloudkit';

export function AdminDashboard({
  session,
  language,
  isDark,
  allReports,
  partners,
  rewards,
  cloudKitConfig,
  syncState,
  onUpdateReportStatus,
  onDeleteReportAdmin,
  onUpdatePartnerStatus,
  onDeletePartner,
  onToggleRewardActive,
  onSaveCloudKit,
  onSyncNow,
  onSignOut,
  onBackToApp,
  onToggleTheme,
}: Props) {
  const t = copy[language];
  const [section, setSection] = useState<AdminSection>('zones');
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [search, setSearch] = useState('');

  // Inspect / Delete Report modals
  const [inspectingReport, setInspectingReport] = useState<Report | null>(null);
  const [deleteReportTarget, setDeleteReportTarget] = useState<Report | null>(null);
  const [deletePartnerTarget, setDeletePartnerTarget] = useState<PartnerAccount | null>(null);

  // CloudKit Form
  const [containerId, setContainerId] = useState(cloudKitConfig.containerIdentifier);
  const [apiToken, setApiToken] = useState(cloudKitConfig.apiToken);
  const [ckEnv, setCkEnv] = useState<'development' | 'production'>(cloudKitConfig.environment);
  const [ckSaving, setCkSaving] = useState(false);

  // Map refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const fallbackActiveRef = useRef(false);

  const surfaceBg = isDark ? '#13161B' : '#FFFFFF';
  const canvasBg = isDark ? '#0B0D10' : '#F6F7F9';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.08)' : '#E5E7EB';
  const textPrimary = isDark ? '#F3F4F6' : '#0F172A';
  const textMuted = isDark ? '#9CA3AF' : '#64748B';
  const subtleBg = isDark ? 'rgba(255, 255, 255, 0.04)' : '#F8FAFC';

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allReports.filter((r) => {
      const st: ReportStatus = r.status || 'reported';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.ownerUsername || '').toLowerCase().includes(q) ||
        r.place.toLowerCase().includes(q)
      );
    });
  }, [allReports, statusFilter, search]);

  const filteredPartners = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return partners;
    return partners.filter(
      (p) =>
        p.businessName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
    );
  }, [partners, search]);

  const filteredRewards = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rewards;
    return rewards.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.partnerName.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [rewards, search]);

  // Initialize Admin MapLibre map when in 'zones' section
  useEffect(() => {
    if (section !== 'zones' || !mapContainerRef.current || mapRef.current) return;

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: mapContainerRef.current,
        style: isDark ? STYLE_DARK : STYLE_LIGHT,
        center: [26.0911, 44.4362],
        zoom: 11.4,
        attributionControl: false,
      });
    } catch {
      return;
    }

    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    map.on('error', () => {
      if (fallbackActiveRef.current) return;
      fallbackActiveRef.current = true;
      try {
        map.setStyle(OSM_FALLBACK_STYLE);
      } catch {
        // ignore offline style error
      }
    });

    mapRef.current = map;

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(mapContainerRef.current);

    return () => {
      ro.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      fallbackActiveRef.current = false;
    };
  }, [section, isDark]);

  // Update map markers when filteredReports changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || section !== 'zones') return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    filteredReports.forEach((rep) => {
      const st = rep.status || 'reported';
      const color =
        st === 'cleaned'
          ? '#16A34A'
          : st === 'archived'
            ? '#64748B'
            : rep.score >= 7
              ? '#DC2626'
              : rep.score >= 4
                ? '#D97706'
                : '#16A34A';

      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'blob-map-dot cursor-pointer';
      el.style.background = color;
      el.setAttribute('aria-label', rep.title);
      el.addEventListener('click', () => {
        setInspectingReport(rep);
        map.flyTo({ center: [rep.lng, rep.lat], zoom: 14, duration: 450 });
      });

      const marker = new MapLibreMarker({ element: el, anchor: 'center' })
        .setLngLat([rep.lng, rep.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });
  }, [filteredReports, section]);

  const reportedCount = allReports.filter((r) => (r.status || 'reported') === 'reported').length;
  const cleanedCount = allReports.filter((r) => r.status === 'cleaned').length;
  const activePartnersCount = partners.filter((p) => p.status === 'active').length;

  const handleFocusOnMap = (rep: Report) => {
    setInspectingReport(rep);
    mapRef.current?.flyTo({ center: [rep.lng, rep.lat], zoom: 14.5, duration: 500 });
  };

  const navItems: Array<{
    key: AdminSection;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    { key: 'zones', label: t.wasteZones, icon: <MapPin size={15} />, count: allReports.length },
    { key: 'partners', label: t.partnersTab, icon: <Building2 size={15} />, count: partners.length },
    { key: 'rewards', label: t.platformRewards, icon: <Gift size={15} />, count: rewards.length },
    { key: 'cloudkit', label: t.cloudkitSyncTab, icon: <Cloud size={15} /> },
  ];

  const sectionLabel =
    section === 'zones'
      ? t.wasteZones
      : section === 'partners'
        ? t.partnersTab
        : section === 'rewards'
          ? t.platformRewards
          : t.cloudkitSyncTab;

  return (
    <div
      className="flex min-h-screen w-full"
      style={{ backgroundColor: canvasBg, color: textPrimary }}
    >
      {/* Fixed Left Sidebar (256px desktop) */}
      <aside
        className="hidden w-[256px] shrink-0 flex-col justify-between border-r md:flex"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div>
          <div
            className="flex h-[56px] items-center gap-2.5 border-b px-4"
            style={{ borderColor: borderCol }}
          >
            <img
              src={getAssetUrl('assets/blob-logo.png')}
              alt="Blob"
              className="h-7 w-7 rounded-[7px] object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-bold tracking-[-0.2px]" style={{ color: textPrimary }}>
                {t.adminConsole}
              </div>
              <div className="truncate text-[11px]" style={{ color: textMuted }}>
                {session.email}
              </div>
            </div>
          </div>

          <nav className="flex flex-col gap-1 p-3" aria-label={t.adminConsole}>
            <div
              className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold tracking-[0.06em] uppercase"
              style={{ color: textMuted }}
            >
              {language === 'ro' ? 'Operațiuni' : 'Operations'}
            </div>

            {navItems.map((item) => {
              const active = section === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setSection(item.key);
                    setSearch('');
                  }}
                  className="flex h-9 w-full items-center justify-between rounded-[9px] px-2.5 text-[13.5px] font-medium transition-colors"
                  style={{
                    backgroundColor: active
                      ? isDark
                        ? 'rgba(40, 205, 65, 0.14)'
                        : 'rgba(22, 163, 74, 0.1)'
                      : 'transparent',
                    color: active ? (isDark ? '#4ADE80' : '#15803D') : textPrimary,
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span className="tabular-nums text-[12px]" style={{ color: textMuted }}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-1.5 border-t p-3" style={{ borderColor: borderCol }}>
          <button
            type="button"
            onClick={onBackToApp}
            className="flex h-8 w-full items-center gap-2 rounded-[8px] px-2.5 text-[13px] font-medium transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
            style={{ color: textPrimary }}
          >
            <ArrowLeft size={14} />
            <span>{t.backToApp}</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex h-8 w-full items-center gap-2 rounded-[8px] px-2.5 text-[13px] font-medium text-[#DC2626] transition-colors hover:bg-red-500/10"
          >
            <LogOut size={14} />
            <span>{t.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Action on Right */}
        <header
          className="sticky top-0 z-10 flex h-[56px] items-center justify-between gap-4 border-b px-5 lg:px-8"
          style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
        >
          <div className="flex min-w-0 items-center gap-2 text-[13px]">
            <span className="hidden sm:inline" style={{ color: textMuted }}>
              {t.adminConsole}
            </span>
            <span className="hidden sm:inline" style={{ color: textMuted }}>
              /
            </span>
            <span className="truncate font-semibold" style={{ color: textPrimary }}>
              {sectionLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Compact Mobile Nav */}
            <div className="flex items-center gap-1 md:hidden">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setSection(item.key);
                    setSearch('');
                  }}
                  className="rounded-[7px] px-2 py-1 text-[11.5px] font-semibold"
                  style={{
                    backgroundColor: section === item.key ? subtleBg : 'transparent',
                    color: section === item.key ? textPrimary : textMuted,
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle theme"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] border transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                style={{ borderColor: borderCol, color: textMuted }}
              >
                {isDark ? <Sun size={14} /> : <Moon size={14} />}
              </button>
            )}

            {cloudKitConfig.enabled && (
              <Button
                type="button"
                variant="filled"
                tint={GREEN}
                size="sm"
                loading={syncState === 'connecting'}
                icon={<RefreshCw size={13} />}
                onClick={() => void onSyncNow()}
                className="shrink-0 whitespace-nowrap"
              >
                {t.cloudkitSyncNow}
              </Button>
            )}
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 p-5 lg:p-8">
          {/* Single-Elevation Horizontal KPI Strip with Hairline Dividers */}
          <div
            className="grid grid-cols-2 divide-y rounded-[12px] border lg:grid-cols-4 lg:divide-x lg:divide-y-0"
            style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
          >
            {[
              { label: t.wasteZones, value: allReports.length },
              { label: t.reportedStatus, value: reportedCount },
              { label: t.cleanedStatus, value: cleanedCount },
              { label: t.partnersTab, value: activePartnersCount },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="flex flex-col justify-between px-5 py-4"
                style={{ borderColor: borderCol }}
              >
                <span
                  className="text-[11.5px] font-semibold tracking-[0.04em] uppercase"
                  style={{ color: textMuted }}
                >
                  {kpi.label}
                </span>
                <span
                  className="tabular-nums mt-2 text-[26px] leading-none font-bold tracking-[-0.03em]"
                  style={{ color: textPrimary }}
                >
                  {kpi.value}
                </span>
              </div>
            ))}
          </div>

          {/* Section 1: Waste Zones Oversight (Map + High-Density List Split View) */}
          {section === 'zones' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div
                className="overflow-hidden rounded-[12px] border xl:col-span-5"
                style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
              >
                <div className="h-[380px] w-full xl:h-[540px]" ref={mapContainerRef} />
              </div>

              <div
                className="flex flex-col overflow-hidden rounded-[12px] border xl:col-span-7"
                style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
                  style={{ borderColor: borderCol }}
                >
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['all', t.allStatuses],
                        ['reported', t.reportedStatus],
                        ['cleaned', t.cleanedStatus],
                        ['archived', t.archivedStatus],
                      ] as const
                    ).map(([key, label]) => {
                      const active = statusFilter === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setStatusFilter(key)}
                          className="rounded-[7px] px-2.5 py-1 text-[12px] font-medium transition-colors"
                          style={{
                            backgroundColor: active ? subtleBg : 'transparent',
                            color: active ? textPrimary : textMuted,
                            border: active ? `1px solid ${borderCol}` : '1px solid transparent',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="flex h-8 w-full items-center gap-2 rounded-[8px] border px-2.5 sm:w-[210px]"
                    style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                  >
                    <Search size={14} color={textMuted} className="shrink-0" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={language === 'ro' ? 'Caută zonă...' : 'Search zone...'}
                      className="w-full bg-transparent text-[13px] outline-none"
                      style={{ color: textPrimary }}
                    />
                  </div>
                </div>

                <div className="max-h-[486px] divide-y overflow-y-auto" style={{ borderColor: borderCol }}>
                  {filteredReports.length === 0 ? (
                    <div className="p-10 text-center text-[13.5px]" style={{ color: textMuted }}>
                      {t.noScans}
                    </div>
                  ) : (
                    filteredReports.map((rep) => {
                      const st: ReportStatus = rep.status || 'reported';
                      const statusColor =
                        st === 'cleaned'
                          ? '#16A34A'
                          : st === 'archived'
                            ? textMuted
                            : rep.score >= 7
                              ? '#DC2626'
                              : '#D97706';
                      const statusLabel =
                        st === 'cleaned'
                          ? t.cleanedStatus
                          : st === 'archived'
                            ? t.archivedStatus
                            : t.reportedStatus;

                      return (
                        <div
                          key={rep.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                          style={{ borderColor: borderCol }}
                        >
                          <button
                            type="button"
                            onClick={() => handleFocusOnMap(rep)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            {rep.photoDataUrl ? (
                              <img
                                src={rep.photoDataUrl}
                                alt={rep.title}
                                className="h-9 w-9 shrink-0 rounded-[7px] border object-cover"
                                style={{ borderColor: borderCol }}
                              />
                            ) : (
                              <div
                                className="tabular-nums flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border font-mono text-[13px] font-bold"
                                style={{
                                  backgroundColor: subtleBg,
                                  borderColor: borderCol,
                                  color: statusColor,
                                }}
                              >
                                {rep.score}
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13.5px] font-semibold" style={{ color: textPrimary }}>
                                {rep.title}
                              </div>
                              <div className="truncate text-[12px]" style={{ color: textMuted }}>
                                @{rep.ownerUsername || 'blob'} ·{' '}
                                <span className="tabular-nums font-mono">{rep.date}</span> ·{' '}
                                <span style={{ color: statusColor, fontWeight: 600 }}>
                                  {statusLabel}
                                </span>
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFocusOnMap(rep)}
                              aria-label={t.inspectReport}
                              className="flex h-7 w-7 items-center justify-center rounded-[6px] border hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                              style={{ borderColor: borderCol, color: textPrimary }}
                            >
                              <Eye size={13} />
                            </button>

                            {st !== 'cleaned' ? (
                              <button
                                type="button"
                                onClick={() => void onUpdateReportStatus(rep.id, 'cleaned')}
                                className="inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-semibold text-white whitespace-nowrap"
                                style={{ backgroundColor: '#16A34A' }}
                              >
                                <CheckCircle2 size={12} />
                                <span>{t.markCleaned}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void onUpdateReportStatus(rep.id, 'reported')}
                                className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border px-2.5 text-[12px] font-medium whitespace-nowrap hover:bg-black/[0.03]"
                                style={{ borderColor: borderCol, color: textPrimary }}
                              >
                                <RotateCcw size={12} />
                                <span>{t.reopenZone}</span>
                              </button>
                            )}

                            {st !== 'archived' && (
                              <button
                                type="button"
                                onClick={() => void onUpdateReportStatus(rep.id, 'archived')}
                                aria-label={t.archiveZone}
                                className="flex h-7 w-7 items-center justify-center rounded-[6px] border hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                                style={{ borderColor: borderCol, color: textMuted }}
                              >
                                <Archive size={13} />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setDeleteReportTarget(rep)}
                              aria-label={t.deleteReport}
                              className="flex h-7 w-7 items-center justify-center rounded-[6px] border text-[#DC2626] hover:bg-red-500/10"
                              style={{ borderColor: borderCol }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Section 2: Partner Accounts Oversight */}
          {section === 'partners' && (
            <div
              className="overflow-hidden rounded-[12px] border"
              style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3"
                style={{ borderColor: borderCol }}
              >
                <h2 className="text-[14px] font-semibold" style={{ color: textPrimary }}>
                  {t.partnersTab}
                </h2>
                <div
                  className="flex h-8 w-full items-center gap-2 rounded-[8px] border px-2.5 sm:w-[250px]"
                  style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                >
                  <Search size={14} color={textMuted} className="shrink-0" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={language === 'ro' ? 'Caută partener...' : 'Search partner...'}
                    className="w-full bg-transparent text-[13px] outline-none"
                    style={{ color: textPrimary }}
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr
                      className="border-b text-[11.5px] font-semibold tracking-[0.04em] uppercase"
                      style={{ borderColor: borderCol, color: textMuted, backgroundColor: subtleBg }}
                    >
                      <th className="px-5 py-2.5">{t.businessName}</th>
                      <th className="px-4 py-2.5">{t.email}</th>
                      <th className="px-4 py-2.5">{t.city}</th>
                      <th className="px-4 py-2.5 text-right">{t.rewardsTitle}</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-5 py-2.5 text-right">
                        {language === 'ro' ? 'Acțiuni' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: borderCol }}>
                    {filteredPartners.map((partner) => {
                      const pRewards = rewards.filter((r) => r.partnerId === partner.id);
                      const isActive = partner.status === 'active';
                      return (
                        <tr key={partner.id} style={{ borderColor: borderCol }}>
                          <td className="px-5 py-3">
                            <div className="text-[13.5px] font-semibold" style={{ color: textPrimary }}>
                              {partner.businessName}
                            </div>
                            <div className="text-[12px] capitalize" style={{ color: textMuted }}>
                              {partner.category}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[12.5px]" style={{ color: textMuted }}>
                            {partner.email}
                          </td>
                          <td className="px-4 py-3 text-[13px]" style={{ color: textPrimary }}>
                            {partner.city}
                          </td>
                          <td
                            className="tabular-nums px-4 py-3 text-right font-mono text-[13px] font-semibold"
                            style={{ color: textPrimary }}
                          >
                            {pRewards.length}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium capitalize"
                              style={{ color: isActive ? '#16A34A' : '#D97706' }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: isActive ? '#16A34A' : '#D97706' }}
                              />
                              {partner.status}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void onUpdatePartnerStatus(
                                    partner.id,
                                    isActive ? 'suspended' : 'active'
                                  )
                                }
                                className="h-7 rounded-[6px] border px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                                style={{
                                  borderColor: borderCol,
                                  color: isActive ? '#D97706' : '#16A34A',
                                }}
                              >
                                {isActive ? t.suspendPartner : t.activatePartner}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletePartnerTarget(partner)}
                                aria-label={t.delete}
                                className="flex h-7 w-7 items-center justify-center rounded-[6px] border text-[#DC2626] hover:bg-red-500/10"
                                style={{ borderColor: borderCol }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Section 3: All Platform Rewards */}
          {section === 'rewards' && (
            <div
              className="overflow-hidden rounded-[12px] border"
              style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3"
                style={{ borderColor: borderCol }}
              >
                <h2 className="text-[14px] font-semibold" style={{ color: textPrimary }}>
                  {t.platformRewards}
                </h2>
                <div
                  className="flex h-8 w-full items-center gap-2 rounded-[8px] border px-2.5 sm:w-[250px]"
                  style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                >
                  <Search size={14} color={textMuted} className="shrink-0" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={language === 'ro' ? 'Caută recompensă...' : 'Search reward...'}
                    className="w-full bg-transparent text-[13px] outline-none"
                    style={{ color: textPrimary }}
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr
                      className="border-b text-[11.5px] font-semibold tracking-[0.04em] uppercase"
                      style={{ borderColor: borderCol, color: textMuted, backgroundColor: subtleBg }}
                    >
                      <th className="px-5 py-2.5">{t.rewardTitle}</th>
                      <th className="px-4 py-2.5">{t.partnerRole}</th>
                      <th className="px-4 py-2.5 text-right">{t.pointsCost}</th>
                      <th className="px-4 py-2.5 text-right">{t.totalRedemptions}</th>
                      <th className="px-5 py-2.5">{t.activeStatus}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: borderCol }}>
                    {filteredRewards.map((reward) => {
                      const thumb = sanitizeImageUrl(reward.imageUrl);
                      return (
                        <tr key={reward.id} style={{ borderColor: borderCol }}>
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={reward.title}
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-12 shrink-0 rounded-[6px] border object-cover"
                                  style={{ borderColor: borderCol }}
                                />
                              ) : (
                                <div
                                  className="flex h-9 w-12 shrink-0 items-center justify-center rounded-[6px] border"
                                  style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                                >
                                  <Gift size={14} color={textMuted} />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-[13.5px] font-semibold" style={{ color: textPrimary }}>
                                  {reward.title}
                                </div>
                                <div className="max-w-[320px] truncate text-[12px]" style={{ color: textMuted }}>
                                  {reward.description}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[13px]" style={{ color: textMuted }}>
                            {reward.partnerName}
                          </td>
                          <td
                            className="tabular-nums px-4 py-3 text-right font-mono text-[13px] font-semibold"
                            style={{ color: isDark ? '#4ADE80' : '#16A34A' }}
                          >
                            {reward.pointsCost}
                          </td>
                          <td
                            className="tabular-nums px-4 py-3 text-right font-mono text-[13px]"
                            style={{ color: textPrimary }}
                          >
                            {reward.redemptionCount}
                          </td>
                          <td className="px-5 py-3">
                            <Switch
                              checked={reward.active}
                              aria-label={reward.title}
                              onCheckedChange={() => void onToggleRewardActive(reward)}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Section 4: CloudKit JS Sync Configuration */}
          {section === 'cloudkit' && (
            <div
              className="max-w-[580px] rounded-[12px] border p-6"
              style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
            >
              <div className="flex items-start gap-3">
                <Cloud
                  size={20}
                  color={cloudKitConfig.enabled && syncState !== 'error' ? '#16A34A' : textMuted}
                  className="mt-0.5 shrink-0"
                />
                <div>
                  <div className="text-[15px] font-bold" style={{ color: textPrimary }}>
                    {cloudKitConfig.enabled && syncState !== 'error'
                      ? t.cloudkitConnected
                      : t.cloudkitLocalOnly}
                  </div>
                  <div className="mt-0.5 text-[13px]" style={{ color: textMuted }}>
                    {t.cloudkitSubtitle}
                  </div>
                </div>
              </div>

              <form
                className="mt-5 flex flex-col gap-3.5"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setCkSaving(true);
                  try {
                    await onSaveCloudKit({
                      enabled: Boolean(containerId.trim() && apiToken.trim()),
                      containerIdentifier: containerId.trim(),
                      apiToken: apiToken.trim(),
                      environment: ckEnv,
                      lastSyncedAt: Date.now(),
                    });
                  } finally {
                    setCkSaving(false);
                  }
                }}
              >
                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                    Container Identifier
                  </label>
                  <Input
                    size="md"
                    value={containerId}
                    onValueChange={setContainerId}
                    placeholder="iCloud.com.sebastian.blob"
                    style={{ maxWidth: '100%' }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                    CloudKit JS API Token
                  </label>
                  <Input
                    size="md"
                    type="password"
                    value={apiToken}
                    onValueChange={setApiToken}
                    placeholder="CloudKit JS API Token"
                    style={{ maxWidth: '100%' }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                    Environment
                  </label>
                  <SegmentedControl
                    size="md"
                    className="blob-full-segmented"
                    value={ckEnv}
                    onValueChange={(v) => setCkEnv(v as 'development' | 'production')}
                    items={[
                      { value: 'development', label: 'Development' },
                      { value: 'production', label: 'Production' },
                    ]}
                  />
                </div>
                <Button
                  type="submit"
                  variant="filled"
                  tint={GREEN}
                  size="md"
                  loading={ckSaving}
                  className="mt-1"
                >
                  {t.cloudkitConfigure}
                </Button>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Inspect Report Modal */}
      <Modal
        open={Boolean(inspectingReport)}
        onOpenChange={(open) => {
          if (!open) setInspectingReport(null);
        }}
        title={t.inspectReport}
        size="lg"
      >
        {inspectingReport && (
          <div className="flex flex-col gap-4">
            {inspectingReport.photoDataUrl && (
              <img
                src={inspectingReport.photoDataUrl}
                alt={inspectingReport.title}
                className="max-h-[220px] w-full rounded-[10px] border object-cover"
                style={{ borderColor: borderCol }}
              />
            )}
            <div>
              <h3 className="text-[17px] font-bold" style={{ color: textPrimary }}>
                {inspectingReport.title}
              </h3>
              <p className="mt-1 text-[13px]" style={{ color: textMuted }}>
                @{inspectingReport.ownerUsername || 'blob'} ·{' '}
                <span className="tabular-nums font-mono">{inspectingReport.date}</span> ·{' '}
                {inspectingReport.place}
              </p>
            </div>

            <div
              className="grid grid-cols-2 divide-x rounded-[10px] border"
              style={{ backgroundColor: subtleBg, borderColor: borderCol }}
            >
              <div className="p-3" style={{ borderColor: borderCol }}>
                <div className="text-[11.5px] font-medium" style={{ color: textMuted }}>
                  {t.pollution}
                </div>
                <div className="tabular-nums mt-1 font-mono text-[20px] font-bold" style={{ color: textPrimary }}>
                  {inspectingReport.score}/10
                </div>
              </div>
              <div className="p-3" style={{ borderColor: borderCol }}>
                <div className="text-[11.5px] font-medium" style={{ color: textMuted }}>
                  Status
                </div>
                <div
                  className="mt-1 text-[16px] font-bold capitalize"
                  style={{
                    color: inspectingReport.status === 'cleaned' ? '#16A34A' : '#D97706',
                  }}
                >
                  {inspectingReport.status || 'reported'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              {(inspectingReport.status || 'reported') !== 'cleaned' ? (
                <Button
                  type="button"
                  variant="filled"
                  tint={GREEN}
                  icon={<CheckCircle2 size={15} />}
                  onClick={() => {
                    void onUpdateReportStatus(inspectingReport.id, 'cleaned');
                    setInspectingReport(null);
                  }}
                >
                  {t.markCleaned}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="glass"
                  icon={<RotateCcw size={15} />}
                  onClick={() => {
                    void onUpdateReportStatus(inspectingReport.id, 'reported');
                    setInspectingReport(null);
                  }}
                >
                  {t.reopenZone}
                </Button>
              )}
              <Button
                type="button"
                variant="glass"
                icon={<Archive size={15} />}
                onClick={() => {
                  void onUpdateReportStatus(inspectingReport.id, 'archived');
                  setInspectingReport(null);
                }}
              >
                {t.archiveZone}
              </Button>
              <Button
                type="button"
                destructive
                icon={<Trash2 size={15} />}
                onClick={() => {
                  const target = inspectingReport;
                  setInspectingReport(null);
                  setDeleteReportTarget(target);
                }}
              >
                {t.deleteReport}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Report Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteReportTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteReportTarget(null);
        }}
        title={t.deleteReport}
        description={t.deleteZoneConfirm}
        actions={
          <>
            <Button type="button" variant="glass" onClick={() => setDeleteReportTarget(null)}>
              {t.cancel}
            </Button>
            <Button
              type="button"
              destructive
              onClick={() => {
                if (deleteReportTarget) {
                  void onDeleteReportAdmin(deleteReportTarget.id);
                }
                setDeleteReportTarget(null);
              }}
            >
              {t.deleteReport}
            </Button>
          </>
        }
      />

      {/* Delete Partner Confirmation Dialog */}
      <Dialog
        open={Boolean(deletePartnerTarget)}
        onOpenChange={(open) => {
          if (!open) setDeletePartnerTarget(null);
        }}
        title={t.delete}
        description={t.deletePartnerConfirm}
        actions={
          <>
            <Button type="button" variant="glass" onClick={() => setDeletePartnerTarget(null)}>
              {t.cancel}
            </Button>
            <Button
              type="button"
              destructive
              onClick={() => {
                if (deletePartnerTarget) {
                  void onDeletePartner(deletePartnerTarget.id);
                }
                setDeletePartnerTarget(null);
              }}
            >
              {t.delete}
            </Button>
          </>
        }
      />
    </div>
  );
}
