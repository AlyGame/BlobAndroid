import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  NavigationControl,
  type GeoJSONSource,
  type StyleSpecification,
} from 'maplibre-gl';
import {
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Circle,
  Cloud,
  Eye,
  Gift,
  LogOut,
  MapPin,
  MousePointer2,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  Button,
  Dialog,
  Input,
  Modal,
  SearchField,
  SegmentedControl,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  Switch,
} from 'glisse';
import { copy, GREEN, IOS_BLUE } from '../copy';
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
import { getAssetUrl } from '../utils/platform';
import {
  initializeCloudKitAuth,
  signOutCloudKit,
  type CloudKitAuthState,
} from '../services/cloudkit';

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
  onDeleteReportsAdminBatch?: (reportIds: string[]) => Promise<void>;
  onUpdatePartnerStatus: (partnerId: string, status: PartnerStatus) => Promise<void>;
  onDeletePartner: (partnerId: string) => Promise<void>;
  onToggleRewardActive: (reward: Reward) => Promise<void>;
  onSaveCloudKit: (cfg: CloudKitConfig) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onSignOut: () => void;
  onBackToApp: () => void;
};

type AdminSection = 'zones' | 'partners' | 'rewards' | 'cloudkit';
type DrawMode = 'pan' | 'rect' | 'circle';
type DrawnShape =
  | { type: 'rect'; start: [number, number]; end: [number, number] }
  | { type: 'circle'; center: [number, number]; radiusMeters: number };

function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function shapeToGeoJSON(shape: DrawnShape | null): GeoJSON.FeatureCollection {
  if (!shape) {
    return { type: 'FeatureCollection', features: [] };
  }
  if (shape.type === 'rect') {
    const minLng = Math.min(shape.start[0], shape.end[0]);
    const maxLng = Math.max(shape.start[0], shape.end[0]);
    const minLat = Math.min(shape.start[1], shape.end[1]);
    const maxLat = Math.max(shape.start[1], shape.end[1]);
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [minLng, minLat],
                [maxLng, minLat],
                [maxLng, maxLat],
                [minLng, maxLat],
                [minLng, minLat],
              ],
            ],
          },
        },
      ],
    };
  }
  const steps = 64;
  const coords: [number, number][] = [];
  const latRad = (shape.center[1] * Math.PI) / 180;
  const metersPerDegLat = 111320;
  const metersPerDegLng = Math.max(1, 111320 * Math.cos(latRad));
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const dx = Math.cos(angle) * shape.radiusMeters;
    const dy = Math.sin(angle) * shape.radiusMeters;
    coords.push([
      shape.center[0] + dx / metersPerDegLng,
      shape.center[1] + dy / metersPerDegLat,
    ]);
  }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [coords] },
      },
    ],
  };
}

function isReportInsideShape(rep: Report, shape: DrawnShape | null): boolean {
  if (!shape) return false;
  if (shape.type === 'rect') {
    const minLng = Math.min(shape.start[0], shape.end[0]);
    const maxLng = Math.max(shape.start[0], shape.end[0]);
    const minLat = Math.min(shape.start[1], shape.end[1]);
    const maxLat = Math.max(shape.start[1], shape.end[1]);
    return rep.lng >= minLng && rep.lng <= maxLng && rep.lat >= minLat && rep.lat <= maxLat;
  }
  return haversineMeters(shape.center, [rep.lng, rep.lat]) <= shape.radiusMeters;
}

const SELECTION_SOURCE_ID = 'admin-selection-zone';
const SELECTION_FILL_ID = 'admin-selection-zone-fill';
const SELECTION_LINE_ID = 'admin-selection-zone-line';

export function AdminDashboard({
  session,
  language,
  colors,
  isDark,
  allReports,
  partners,
  rewards,
  cloudKitConfig,
  syncState,
  onUpdateReportStatus,
  onDeleteReportAdmin,
  onDeleteReportsAdminBatch,
  onUpdatePartnerStatus,
  onDeletePartner,
  onToggleRewardActive,
  onSaveCloudKit,
  onSyncNow,
  onSignOut,
  onBackToApp,
}: Props) {
  const t = copy[language];
  const [section, setSection] = useState<AdminSection>('zones');
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [search, setSearch] = useState('');

  // Inspect / Delete Report modals
  const [inspectingReport, setInspectingReport] = useState<Report | null>(null);
  const [deleteReportTarget, setDeleteReportTarget] = useState<Report | null>(null);
  const [deletingReport, setDeletingReport] = useState(false);
  const [deleteNotice, setDeleteNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [deletePartnerTarget, setDeletePartnerTarget] = useState<PartnerAccount | null>(null);

  // Zone drawing & bulk delete
  const [drawMode, setDrawMode] = useState<DrawMode>('pan');
  const [drawnShape, setDrawnShape] = useState<DrawnShape | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const drawModeRef = useRef<DrawMode>('pan');
  const dragStartRef = useRef<[number, number] | null>(null);
  drawModeRef.current = drawMode;

  // CloudKit Form
  const [containerId, setContainerId] = useState(cloudKitConfig.containerIdentifier);
  const [apiToken, setApiToken] = useState(cloudKitConfig.apiToken);
  const [ckEnv, setCkEnv] = useState<'development' | 'production'>(cloudKitConfig.environment);
  const [ckSaving, setCkSaving] = useState(false);
  const [cloudKitAuth, setCloudKitAuth] = useState<CloudKitAuthState>({
    authenticated: false,
    userRecordName: null,
  });
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    if (!cloudKitConfig.enabled) return;
    let cancelled = false;
    const handleAuthChanged = (event: Event) => {
      const next = (event as CustomEvent<CloudKitAuthState>).detail;
      if (!cancelled && next) setCloudKitAuth(next);
    };
    window.addEventListener('blob-cloudkit-auth-changed', handleAuthChanged);
    void initializeCloudKitAuth(cloudKitConfig)
      .then((auth) => {
        if (!cancelled) setCloudKitAuth(auth);
      })
      .catch((error) => {
        if (!cancelled) {
          console.error('[Blob CloudKit] Authentication setup failed', error);
        }
      });
    return () => {
      cancelled = true;
      window.removeEventListener('blob-cloudkit-auth-changed', handleAuthChanged);
    };
  }, [cloudKitConfig]);

  // Map refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const fallbackActiveRef = useRef(false);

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

  const selectedReportsInShape = useMemo(
    () => (drawnShape ? filteredReports.filter((r) => isReportInsideShape(r, drawnShape)) : []),
    [filteredReports, drawnShape]
  );

  // Toggle map panning when drawing
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (drawMode === 'pan') {
      map.dragPan.enable();
      map.getCanvas().style.cursor = '';
    } else {
      map.dragPan.disable();
      map.getCanvas().style.cursor = 'crosshair';
    }
  }, [drawMode]);

  // Update drawn shape GeoJSON on map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || section !== 'zones') return;
    const syncShape = () => {
      const existing = map.getSource(SELECTION_SOURCE_ID) as GeoJSONSource | undefined;
      if (existing) {
        existing.setData(shapeToGeoJSON(drawnShape));
        return;
      }
      if (!map.isStyleLoaded()) return;
      map.addSource(SELECTION_SOURCE_ID, {
        type: 'geojson',
        data: shapeToGeoJSON(drawnShape),
      });
      map.addLayer({
        id: SELECTION_FILL_ID,
        type: 'fill',
        source: SELECTION_SOURCE_ID,
        paint: {
          'fill-color': '#FF3B30',
          'fill-opacity': 0.18,
        },
      });
      map.addLayer({
        id: SELECTION_LINE_ID,
        type: 'line',
        source: SELECTION_SOURCE_ID,
        paint: {
          'line-color': '#FF3B30',
          'line-width': 2.5,
          'line-dasharray': [2, 2],
        },
      });
    };
    syncShape();
    map.on('styledata', syncShape);
    return () => {
      map.off('styledata', syncShape);
    };
  }, [drawnShape, section]);

  const handleSingleDelete = async () => {
    if (!deleteReportTarget || deletingReport) return;
    setDeletingReport(true);
    setDeleteNotice(null);
    try {
      await onDeleteReportAdmin(deleteReportTarget.id);
      setDeleteReportTarget(null);
      setDeleteNotice({ error: false, message: language === 'ro' ? 'Raportarea a fost ștearsă.' : 'Report deleted.' });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setDeleteNotice({ error: true, message: language === 'ro' ? `Ștergerea a eșuat. ${detail}` : `Deletion failed. ${detail}` });
    } finally {
      setDeletingReport(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedReportsInShape.length === 0 || bulkDeleting) return;
    setBulkDeleting(true);
    setDeleteNotice(null);
    const ids = selectedReportsInShape.map((r) => r.id);
    try {
      if (onDeleteReportsAdminBatch) {
        await onDeleteReportsAdminBatch(ids);
      } else {
        for (const id of ids) await onDeleteReportAdmin(id);
      }
      setDrawnShape(null);
      setDrawMode('pan');
      setDeleteNotice({ error: false, message: language === 'ro' ? `Raportări șterse: ${ids.length}.` : `Reports deleted: ${ids.length}.` });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setDeleteNotice({ error: true, message: language === 'ro' ? `Ștergere incompletă. ${detail}` : `Deletion incomplete. ${detail}` });
    } finally {
      setBulkDeleteOpen(false);
      setBulkDeleting(false);
    }
  };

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

    const handleMouseDown = (e: { lngLat: { lng: number; lat: number } }) => {
      const mode = drawModeRef.current;
      if (mode === 'pan') return;
      const pt: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      dragStartRef.current = pt;
      if (mode === 'rect') {
        setDrawnShape({ type: 'rect', start: pt, end: pt });
      } else {
        setDrawnShape({ type: 'circle', center: pt, radiusMeters: 20 });
      }
    };

    const handleMouseMove = (e: { lngLat: { lng: number; lat: number } }) => {
      const start = dragStartRef.current;
      const mode = drawModeRef.current;
      if (!start || mode === 'pan') return;
      const pt: [number, number] = [e.lngLat.lng, e.lngLat.lat];
      if (mode === 'rect') {
        setDrawnShape({ type: 'rect', start, end: pt });
      } else {
        setDrawnShape({
          type: 'circle',
          center: start,
          radiusMeters: Math.max(20, haversineMeters(start, pt)),
        });
      }
    };

    const handleMouseUp = () => {
      dragStartRef.current = null;
    };

    map.on('mousedown', handleMouseDown);
    map.on('mousemove', handleMouseMove);
    map.on('mouseup', handleMouseUp);

    map.on('error', () => {
      if (fallbackActiveRef.current) return;
      fallbackActiveRef.current = true;
      try {
        map.setStyle(OSM_FALLBACK_STYLE, { diff: false });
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
          ? '#28CD41'
          : st === 'archived'
            ? '#8E8E93'
            : rep.score >= 7
              ? '#FF3B30'
              : rep.score >= 4
                ? '#FF9F0A'
                : '#28CD41';

      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'blob-map-dot cursor-pointer';
      const inShape = isReportInsideShape(rep, drawnShape);
      el.style.background = inShape ? '#FF3B30' : color;
      if (inShape) {
        el.style.boxShadow = '0 0 0 4px rgba(255, 59, 48, 0.35)';
        el.style.transform = 'scale(1.25)';
      }
      el.setAttribute('aria-label', rep.title);
      el.addEventListener('click', () => {
        if (drawModeRef.current !== 'pan') return;
        setInspectingReport(rep);
        map.flyTo({ center: [rep.lng, rep.lat], zoom: 14, duration: 450 });
      });

      const marker = new MapLibreMarker({ element: el, anchor: 'center' })
        .setLngLat([rep.lng, rep.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });
  }, [filteredReports, section, drawnShape]);

  const reportedCount = allReports.filter((r) => (r.status || 'reported') === 'reported').length;
  const cleanedCount = allReports.filter((r) => r.status === 'cleaned').length;
  const activePartnersCount = partners.filter((p) => p.status === 'active').length;

  const handleFocusOnMap = (rep: Report) => {
    setInspectingReport(rep);
    mapRef.current?.flyTo({ center: [rep.lng, rep.lat], zoom: 14.5, duration: 500 });
  };

  return (
    <div
      className="min-h-full w-full"
      style={{ backgroundColor: colors.bg, color: colors.text }}
    >
      {deleteNotice && (
        <div role={deleteNotice.error ? 'alert' : 'status'} className="fixed right-4 top-4 z-[10000] flex max-w-md items-start gap-3 rounded-xl border p-4 shadow-lg" style={{ backgroundColor: colors.bg, color: colors.text, borderColor: deleteNotice.error ? '#ef4444' : '#22c55e' }}>
          <span>{deleteNotice.message}</span>
          <button type="button" aria-label={language === 'ro' ? 'Închide' : 'Dismiss'} onClick={() => setDeleteNotice(null)}><X size={18} /></button>
        </div>
      )}
      <SidebarProvider defaultOpen>
        <Sidebar value={section} onValueChange={(v) => setSection(v as AdminSection)}>
          <SidebarHeader>
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <img
                src={getAssetUrl('assets/blob-logo.png')}
                alt="Blob"
                className="h-7 w-7 rounded-[8px] object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-bold" style={{ color: colors.text }}>
                  {t.adminConsole}
                </div>
                <div className="truncate text-[11.5px]" style={{ color: colors.secondary }}>
                  {session.email}
                </div>
              </div>
            </div>
          </SidebarHeader>

          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Operations</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      value="zones"
                      isActive={section === 'zones'}
                      onClick={() => setSection('zones')}
                    >
                      <MapPin size={16} />
                      <span>{t.wasteZones}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      value="partners"
                      isActive={section === 'partners'}
                      onClick={() => setSection('partners')}
                    >
                      <Building2 size={16} />
                      <span>{t.partnersTab}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      value="rewards"
                      isActive={section === 'rewards'}
                      onClick={() => setSection('rewards')}
                    >
                      <Gift size={16} />
                      <span>{t.platformRewards}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      value="cloudkit"
                      isActive={section === 'cloudkit'}
                      onClick={() => setSection('cloudkit')}
                    >
                      <Cloud size={16} />
                      <span>{t.cloudkitSyncTab}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter>
            <div className="flex flex-col gap-1.5">
              <Button
                type="button"
                variant="glass"
                size="sm"
                icon={<ArrowLeft size={14} />}
                onClick={onBackToApp}
                className="w-full !justify-start whitespace-nowrap"
              >
                {t.backToApp}
              </Button>
              <Button
                type="button"
                destructive
                size="sm"
                icon={<LogOut size={14} />}
                onClick={onSignOut}
                className="w-full !justify-start whitespace-nowrap"
              >
                {t.signOut}
              </Button>
            </div>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset>
          <header
            className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b px-6 py-3.5 backdrop-blur-xl"
            style={{
              backgroundColor: colors.nav,
              borderColor: colors.border,
            }}
          >
            <div className="flex items-center gap-3">
              <SidebarTrigger />
              <div>
                <h1 className="text-[18px] font-bold tracking-[-0.3px]" style={{ color: colors.text }}>
                  {section === 'zones' && t.wasteZones}
                  {section === 'partners' && t.partnersTab}
                  {section === 'rewards' && t.platformRewards}
                  {section === 'cloudkit' && t.cloudkitSyncTab}
                </h1>
                <p className="text-[12.5px]" style={{ color: colors.secondary }}>
                  {t.adminConsole}
                </p>
              </div>
            </div>

            {cloudKitConfig.enabled && (
              <Button
                type="button"
                variant="glass"
                size="sm"
                tint={GREEN}
                loading={syncState === 'connecting'}
                icon={<RefreshCw size={14} />}
                onClick={() => void onSyncNow()}
                className="shrink-0 whitespace-nowrap"
              >
                {t.cloudkitSyncNow}
              </Button>
            )}
          </header>

          <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 p-6">
            {/* 4-Column KPI Strip */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                [t.wasteZones, allReports.length],
                [t.reportedStatus, reportedCount],
                [t.cleanedStatus, cleanedCount],
                [t.partnersTab, activePartnersCount],
              ].map(([label, val]) => (
                <div
                  key={String(label)}
                  className="rounded-[18px] border p-4"
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                >
                  <div className="text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                    {label}
                  </div>
                  <div
                    className="tabular-nums mt-1.5 text-[28px] leading-none font-bold tracking-[-0.5px]"
                    style={{ color: colors.text }}
                  >
                    {val}
                  </div>
                </div>
              ))}
            </div>

            {/* Section 1: Waste Zones Oversight (Map + List Split View) */}
            {section === 'zones' && (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                {/* Interactive Map Panel */}
                <div
                  className="overflow-hidden rounded-[20px] border xl:col-span-5"
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                >
                  {/* Zone draw toolbar */}
                  <div
                    className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5"
                    style={{ borderColor: colors.border }}
                  >
                    <button
                      type="button"
                      onClick={() => setDrawMode('pan')}
                      className="flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-semibold transition-colors"
                      style={{
                        backgroundColor: drawMode === 'pan' ? `${IOS_BLUE}22` : 'transparent',
                        color: drawMode === 'pan' ? IOS_BLUE : colors.secondary,
                      }}
                    >
                      <MousePointer2 size={14} />
                      {language === 'ro' ? 'Navigare' : 'Pan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawMode('rect')}
                      className="flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-semibold transition-colors"
                      style={{
                        backgroundColor: drawMode === 'rect' ? 'rgba(255,59,48,0.18)' : 'transparent',
                        color: drawMode === 'rect' ? '#FF3B30' : colors.secondary,
                      }}
                    >
                      <Square size={14} />
                      {language === 'ro' ? 'Pătrat' : 'Square'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawMode('circle')}
                      className="flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-semibold transition-colors"
                      style={{
                        backgroundColor: drawMode === 'circle' ? 'rgba(255,59,48,0.18)' : 'transparent',
                        color: drawMode === 'circle' ? '#FF3B30' : colors.secondary,
                      }}
                    >
                      <Circle size={14} />
                      {language === 'ro' ? 'Cerc' : 'Circle'}
                    </button>
                    {drawnShape && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setDrawnShape(null);
                            setDrawMode('pan');
                          }}
                          className="ml-auto flex items-center gap-1 rounded-[10px] px-2 py-1.5 text-[12px] font-medium"
                          style={{ color: colors.secondary }}
                        >
                          <X size={14} />
                          {language === 'ro' ? 'Golește' : 'Clear'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkDeleteOpen(true)}
                          disabled={selectedReportsInShape.length === 0 || bulkDeleting}
                          className="flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40"
                          style={{ backgroundColor: '#FF3B30' }}
                        >
                          <Trash2 size={13} />
                          {language === 'ro'
                            ? `Șterge (${selectedReportsInShape.length})`
                            : `Delete (${selectedReportsInShape.length})`}
                        </button>
                      </>
                    )}
                  </div>
                  <div className="h-[380px] w-full xl:h-[500px]" ref={mapContainerRef} />
                </div>

                {/* Reports Table / List */}
                <div
                  className="flex flex-col overflow-hidden rounded-[20px] border xl:col-span-7"
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                >
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
                    style={{ borderColor: colors.border }}
                  >
                    <div className="no-scrollbar max-w-full overflow-x-auto">
                      <SegmentedControl
                        size="sm"
                        className="blob-admin-segmented"
                        value={statusFilter}
                        onValueChange={(v) => setStatusFilter(v as 'all' | ReportStatus)}
                        items={[
                          { value: 'all', label: t.allStatuses },
                          { value: 'reported', label: t.reportedStatus },
                          { value: 'cleaned', label: t.cleanedStatus },
                          { value: 'archived', label: t.archivedStatus },
                        ]}
                      />
                    </div>
                    <SearchField
                      size="sm"
                      value={search}
                      onValueChange={setSearch}
                      placeholder={language === 'ro' ? 'Caută zonă...' : 'Search zone...'}
                      className="w-full sm:!w-[210px] shrink-0"
                    />
                  </div>

                  <div className="max-h-[486px] divide-y overflow-y-auto" style={{ borderColor: colors.border }}>
                    {filteredReports.length === 0 ? (
                      <div className="p-8 text-center text-[14px]" style={{ color: colors.secondary }}>
                        {t.noScans}
                      </div>
                    ) : (
                      filteredReports.map((rep) => {
                        const st: ReportStatus = rep.status || 'reported';
                        const statusColor =
                          st === 'cleaned'
                            ? GREEN
                            : st === 'archived'
                              ? colors.secondary
                              : rep.score >= 7
                                ? '#FF3B30'
                                : '#FF9F0A';
                        const statusLabel =
                          st === 'cleaned'
                            ? t.cleanedStatus
                            : st === 'archived'
                              ? t.archivedStatus
                              : t.reportedStatus;

                        return (
                          <div
                            key={rep.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                            style={{ borderColor: colors.border }}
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
                                  className="h-10 w-10 shrink-0 rounded-[10px] object-cover"
                                />
                              ) : (
                                <div
                                  className="tabular-nums flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-[14px] font-bold"
                                  style={{
                                    backgroundColor: `${statusColor}18`,
                                    color: statusColor,
                                  }}
                                >
                                  {rep.score}
                                </div>
                              )}

                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[14px] font-semibold" style={{ color: colors.text }}>
                                  {rep.title}
                                </div>
                                <div className="truncate text-[12px]" style={{ color: colors.secondary }}>
                                  @{rep.ownerUsername || 'blob'} · {rep.date} ·{' '}
                                  <span style={{ color: statusColor, fontWeight: 600 }}>
                                    {statusLabel}
                                  </span>
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                type="button"
                                variant="glass"
                                size="sm"
                                icon={<Eye size={13} />}
                                aria-label={t.inspectReport}
                                onClick={() => handleFocusOnMap(rep)}
                              />
                              {st !== 'cleaned' ? (
                                <Button
                                  type="button"
                                  variant="filled"
                                  tint={GREEN}
                                  size="sm"
                                  icon={<CheckCircle2 size={13} />}
                                  className="whitespace-nowrap"
                                  onClick={() => void onUpdateReportStatus(rep.id, 'cleaned')}
                                >
                                  {t.markCleaned}
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="glass"
                                  size="sm"
                                  icon={<RotateCcw size={13} />}
                                  className="whitespace-nowrap"
                                  onClick={() => void onUpdateReportStatus(rep.id, 'reported')}
                                >
                                  {t.reopenZone}
                                </Button>
                              )}
                              {st !== 'archived' && (
                                <Button
                                  type="button"
                                  variant="glass"
                                  size="sm"
                                  icon={<Archive size={13} />}
                                  aria-label={t.archiveZone}
                                  onClick={() => void onUpdateReportStatus(rep.id, 'archived')}
                                />
                              )}
                              <Button
                                type="button"
                                destructive
                                size="sm"
                                icon={<Trash2 size={13} />}
                                aria-label={t.deleteReport}
                                onClick={() => setDeleteReportTarget(rep)}
                              />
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
                className="overflow-hidden rounded-[20px] border"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr
                        className="border-b text-[12px] font-semibold"
                        style={{
                          borderColor: colors.border,
                          color: colors.secondary,
                        }}
                      >
                        <th className="px-5 py-3">{t.businessName}</th>
                        <th className="px-4 py-3">{t.email}</th>
                        <th className="px-4 py-3">{t.city}</th>
                        <th className="px-4 py-3 text-right">{t.rewardsTitle}</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: colors.border }}>
                      {partners.map((partner) => {
                        const pRewards = rewards.filter((r) => r.partnerId === partner.id);
                        const isActive = partner.status === 'active';
                        return (
                          <tr key={partner.id} style={{ borderColor: colors.border }}>
                            <td className="px-5 py-3.5">
                              <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                                {partner.businessName}
                              </div>
                              <div className="text-[12px] capitalize" style={{ color: colors.secondary }}>
                                {partner.category}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-[13.5px]" style={{ color: colors.secondary }}>
                              {partner.email}
                            </td>
                            <td className="px-4 py-3.5 text-[13.5px]" style={{ color: colors.text }}>
                              {partner.city}
                            </td>
                            <td className="tabular-nums px-4 py-3.5 text-right text-[14px] font-semibold" style={{ color: colors.text }}>
                              {pRewards.length}
                            </td>
                            <td
                              className="px-4 py-3.5 text-[13px] font-semibold capitalize"
                              style={{ color: isActive ? GREEN : '#FF9F0A' }}
                            >
                              {partner.status}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="glass"
                                  size="sm"
                                  tint={isActive ? '#FF9F0A' : GREEN}
                                  className="whitespace-nowrap"
                                  onClick={() =>
                                    void onUpdatePartnerStatus(
                                      partner.id,
                                      isActive ? 'suspended' : 'active'
                                    )
                                  }
                                >
                                  {isActive ? t.suspendPartner : t.activatePartner}
                                </Button>
                                <Button
                                  type="button"
                                  destructive
                                  size="sm"
                                  icon={<Trash2 size={13} />}
                                  aria-label={t.delete}
                                  onClick={() => setDeletePartnerTarget(partner)}
                                />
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
                className="overflow-hidden rounded-[20px] border"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr
                        className="border-b text-[12px] font-semibold"
                        style={{
                          borderColor: colors.border,
                          color: colors.secondary,
                        }}
                      >
                        <th className="px-5 py-3">{t.rewardTitle}</th>
                        <th className="px-4 py-3">{t.partnerRole}</th>
                        <th className="px-4 py-3 text-right">{t.pointsCost}</th>
                        <th className="px-4 py-3 text-right">{t.totalRedemptions}</th>
                        <th className="px-5 py-3">{t.activeStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: colors.border }}>
                      {rewards.map((reward) => (
                        <tr key={reward.id} style={{ borderColor: colors.border }}>
                          <td className="px-5 py-3.5">
                            <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                              {reward.title}
                            </div>
                            <div className="text-[12px]" style={{ color: colors.secondary }}>
                              {reward.description}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-[13.5px]" style={{ color: colors.secondary }}>
                            {reward.partnerName}
                          </td>
                          <td className="tabular-nums px-4 py-3.5 text-right text-[14px] font-semibold" style={{ color: GREEN }}>
                            {reward.pointsCost}
                          </td>
                          <td className="tabular-nums px-4 py-3.5 text-right text-[14px]" style={{ color: colors.text }}>
                            {reward.redemptionCount}
                          </td>
                          <td className="px-5 py-3.5">
                            <Switch
                              checked={reward.active}
                              aria-label={reward.title}
                              onCheckedChange={() => void onToggleRewardActive(reward)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Section 4: CloudKit JS Sync Configuration */}
            {section === 'cloudkit' && (
              <div
                className="max-w-[580px] rounded-[20px] border p-6"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div className="flex items-center gap-3">
                  <Cloud
                    size={24}
                    color={cloudKitConfig.enabled && syncState !== 'error' ? GREEN : IOS_BLUE}
                  />
                  <div>
                    <div className="text-[16px] font-bold" style={{ color: colors.text }}>
                      {cloudKitConfig.enabled && syncState !== 'error'
                        ? t.cloudkitConnected
                        : t.cloudkitLocalOnly}
                    </div>
                    <div className="text-[13px]" style={{ color: colors.secondary }}>
                      {t.cloudkitSubtitle}
                    </div>
                  </div>
                </div>

                {cloudKitConfig.enabled && (
                  <div
                    className="mt-5 rounded-[14px] border p-4"
                    style={{ borderColor: colors.border, backgroundColor: colors.bg }}
                  >
                    <div className="text-[13px] font-semibold" style={{ color: colors.text }}>
                      Apple Admin Authentication
                    </div>
                    <div className="mt-1 text-[12px]" style={{ color: colors.secondary }}>
                      {cloudKitAuth.authenticated
                        ? `Autentificat: ${cloudKitAuth.userRecordName || 'Apple ID'}`
                        : 'Este necesară autentificarea Apple pentru ștergeri și modificări protejate.'}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {cloudKitAuth.authenticated ? (
                        <Button
                          size="md"
                          variant="glass"
                          loading={authBusy}
                          onClick={async () => {
                            setAuthBusy(true);
                            try {
                              setCloudKitAuth(await signOutCloudKit(cloudKitConfig));
                            } finally {
                              setAuthBusy(false);
                            }
                          }}
                        >
                          Sign out
                        </Button>
                      ) : (
                        <Button
                          size="md"
                          variant="filled"
                          loading={authBusy}
                          onClick={async () => {
                            setAuthBusy(true);
                            try {
                              setCloudKitAuth(await initializeCloudKitAuth(cloudKitConfig));
                            } finally {
                              setAuthBusy(false);
                            }
                          }}
                        >
                          Sign in with Apple
                        </Button>
                      )}
                      <div id="apple-sign-in-button" />
                      <div id="apple-sign-out-button" />
                    </div>
                  </div>
                )}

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
                  <Input
                    size="lg"
                    value={containerId}
                    onValueChange={setContainerId}
                    placeholder="iCloud.com.example.blob"
                    style={{ maxWidth: '100%' }}
                  />
                  <Input
                    size="lg"
                    type="password"
                    value={apiToken}
                    onValueChange={setApiToken}
                    placeholder="CloudKit JS API Token"
                    style={{ maxWidth: '100%' }}
                  />
                  <SegmentedControl
                    size="lg"
                    className="blob-full-segmented"
                    value={ckEnv}
                    onValueChange={(v) => setCkEnv(v as 'development' | 'production')}
                    items={[
                      { value: 'development', label: 'Development' },
                      { value: 'production', label: 'Production' },
                    ]}
                  />
                  <Button
                    type="submit"
                    variant="filled"
                    tint={GREEN}
                    size="lg"
                    loading={ckSaving}
                  >
                    {t.cloudkitConfigure}
                  </Button>
                </form>
              </div>
            )}
          </main>
        </SidebarInset>
      </SidebarProvider>

      {/* Inspect Report Glisse Modal */}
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
                className="max-h-[220px] w-full rounded-[14px] object-cover"
              />
            )}
            <div>
              <h3 className="text-[18px] font-bold" style={{ color: colors.text }}>
                {inspectingReport.title}
              </h3>
              <p className="mt-1 text-[13px]" style={{ color: colors.secondary }}>
                @{inspectingReport.ownerUsername || 'blob'} · {inspectingReport.date} ·{' '}
                {inspectingReport.place}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div
                className="rounded-[14px] p-3"
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(120,120,128,0.08)',
                }}
              >
                <div className="text-[12px]" style={{ color: colors.secondary }}>
                  {t.pollution}
                </div>
                <div className="tabular-nums text-[22px] font-bold" style={{ color: colors.text }}>
                  {inspectingReport.score}/10
                </div>
              </div>
              <div
                className="rounded-[14px] p-3"
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(120,120,128,0.08)',
                }}
              >
                <div className="text-[12px]" style={{ color: colors.secondary }}>
                  Status
                </div>
                <div
                  className="text-[18px] font-bold capitalize"
                  style={{
                    color: inspectingReport.status === 'cleaned' ? GREEN : '#FF9F0A',
                  }}
                >
                  {inspectingReport.status || 'reported'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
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

      {/* Delete Report Confirmation Glisse Dialog */}
      <Dialog
        open={Boolean(deleteReportTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingReport) setDeleteReportTarget(null);
        }}
        title={t.deleteReport}
        description={t.deleteZoneConfirm}
        actions={
          <>
            <Button type="button" variant="glass" disabled={deletingReport} onClick={() => setDeleteReportTarget(null)}>
              {t.cancel}
            </Button>
            <Button
              type="button"
              destructive
              disabled={deletingReport}
              onClick={() => void handleSingleDelete()}
            >
              {deletingReport ? (language === 'ro' ? 'Se șterge...' : 'Deleting...') : t.deleteReport}
            </Button>
          </>
        }
      />

      {/* Bulk Delete Reports in Drawn Zone Confirmation Dialog */}
      <Dialog
        open={bulkDeleteOpen}
        onOpenChange={(open) => {
          if (!open && !bulkDeleting) setBulkDeleteOpen(false);
        }}
        title={language === 'ro' ? 'Ștergere scanări din zonă' : 'Delete scans in zone'}
        description={
          language === 'ro'
            ? `Sigur vrei să ștergi definitiv cele ${selectedReportsInShape.length} scanări din interiorul formei desenate?`
            : `Are you sure you want to permanently delete all ${selectedReportsInShape.length} scans inside the drawn shape?`
        }
        actions={
          <>
            <Button
              type="button"
              variant="glass"
              disabled={bulkDeleting}
              onClick={() => setBulkDeleteOpen(false)}
            >
              {t.cancel}
            </Button>
            <Button
              type="button"
              destructive
              disabled={bulkDeleting}
              onClick={() => void handleBulkDelete()}
            >
              {bulkDeleting
                ? language === 'ro'
                  ? 'Se șterg...'
                  : 'Deleting...'
                : language === 'ro'
                  ? `Șterge (${selectedReportsInShape.length})`
                  : `Delete (${selectedReportsInShape.length})`}
            </Button>
          </>
        }
      />

      {/* Delete Partner Confirmation Glisse Dialog */}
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
