import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Navigation, X } from 'lucide-react';
import { Glass, SegmentedControl } from 'glisse';
import { copy, GREEN } from '../copy';
import { sanitizePublicUsername } from '../services/cloudkit';
import type { Language, MapFilter, Report, ThemeColors } from '../types';
import { isIOSDevice, isNativeCapacitor } from '../utils/platform';
import { getMapScore } from '../utils/mapScore';
import { AppleMapView, type AppleMapHandle } from './AppleMapView';
import { LeafFilledIcon } from './BlobIcons';
import { OfflineFallbackMap } from './OfflineFallbackMap';
import { getDevicePosition } from '../services/nativeLocation';

const StandardMapCanvas = React.lazy(() =>
  import('./StandardMapCanvas').catch(() => ({
    default: (props: {
      reports: Report[];
      allReports: Report[];
      mapFilter: MapFilter;
      language: Language;
      isDark: boolean;
      focusReportId?: string | null;
      onSelectReport: (report: Report | null) => void;
      handleRef: React.MutableRefObject<AppleMapHandle | null>;
    }) => <OfflineFallbackMap variant="standard" {...props} />,
  }))
);

class MapErrorBoundary extends React.Component<
  {
    fallback: React.ReactNode;
    children: React.ReactNode;
  },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

type Props = {
  reports: Report[];
  communityReports: Report[];
  mapFilter: MapFilter;
  setMapFilter: (filter: MapFilter) => void;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  focusReportId?: string | null;
  onAlert: (title: string, message: string) => void;
};

export function MapView({
  reports,
  communityReports,
  mapFilter,
  setMapFilter,
  language,
  colors,
  isDark,
  focusReportId,
  onAlert,
}: Props) {
  const isIOS = useMemo(() => isIOSDevice(), []);
  const isNativeIOS = useMemo(() => isIOSDevice() && isNativeCapacitor(), []);
  const mapHandleRef = useRef<AppleMapHandle | null>(null);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!isNativeIOS) return;
    const root = document.querySelector('.blob-mobile-map');
    root?.classList.add('blob-ios-native-map');
    return () => root?.classList.remove('blob-ios-native-map');
  }, [isNativeIOS]);

  const visibleReports = useMemo(() => {
    const raw =
      mapFilter === 'all'
        ? [...reports, ...communityReports]
        : mapFilter === 'mine'
          ? reports
          : communityReports;
    const seen = new Set<string>();
    return raw.filter((r) => {
      if (r.status === 'archived') return false;
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return false;
      if (seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });
  }, [mapFilter, reports, communityReports]);

  useEffect(() => {
    if (!isNativeIOS) return;
    window.dispatchEvent(new CustomEvent('blob-map-reports', {
      detail: visibleReports.map(({ id, lat, lng, score, title, place, status, ownerUsername, isCommunity }) => ({
        id,
        lat,
        lng,
        score,
        title,
        place,
        status,
        ownerUsername,
        isCommunity,
      })),
    }));
  }, [isNativeIOS, visibleReports]);

  useEffect(() => {
    if (!isNativeIOS) return;
    const handleNativeFilter = (event: Event) => {
      const filter = (event as CustomEvent<MapFilter>).detail;
      if (filter === 'all' || filter === 'mine' || filter === 'community') setMapFilter(filter);
    };
    window.addEventListener('blob-map-filter', handleNativeFilter);
    return () => window.removeEventListener('blob-map-filter', handleNativeFilter);
  }, [isNativeIOS, setMapFilter]);

  const allReports = useMemo(
    () => [...reports, ...communityReports],
    [reports, communityReports]
  );

  const handleLocateMe = () => {
    if (isNativeIOS) {
      setLocating(true);
      window.dispatchEvent(new CustomEvent('blob-map-focus', { detail: { user: true } }));
      window.setTimeout(() => setLocating(false), 600);
      return;
    }

    setLocating(true);
    void getDevicePosition(6000)
      .then((position) => {
        setLocating(false);
        const { latitude, longitude } = position;
        mapHandleRef.current?.setUserLocation(latitude, longitude);
        mapHandleRef.current?.flyToLocation(latitude, longitude, 14.8);
      })
      .catch(() => {
        setLocating(false);
        onAlert(
          'Blob',
          language === 'ro'
            ? 'Activează permisiunea de localizare pentru a centra harta.'
            : 'Enable location permission to center the map.'
        );
      });
  };

  const t = copy[language];

  const staticSafetyFallback = (
    <OfflineFallbackMap
      variant={isIOS ? 'apple' : 'standard'}
      reports={visibleReports}
      allReports={allReports}
      mapFilter={mapFilter}
      language={language}
      isDark={isDark}
      focusReportId={focusReportId}
      onSelectReport={setSelectedReport}
      handleRef={mapHandleRef}
    />
  );

  useEffect(() => {
    if (!isNativeIOS || !focusReportId) return;
    const found = allReports.find((r) => r.id === focusReportId);
    if (found && Number.isFinite(found.lat) && Number.isFinite(found.lng)) {
      setSelectedReport(found);
      window.dispatchEvent(new CustomEvent('blob-map-focus', {
        detail: { lat: found.lat, lng: found.lng },
      }));
    }
  }, [isNativeIOS, focusReportId, allReports]);

  useEffect(() => {
    if (!isNativeIOS) return;
    const onSelect = (event: Event) => {
      const reportId = (event as CustomEvent<string>).detail;
      const found = visibleReports.find((r) => r.id === reportId) || allReports.find((r) => r.id === reportId);
      if (found) setSelectedReport(found);
    };
    window.addEventListener('blob-map-select-report', onSelect);
    return () => window.removeEventListener('blob-map-select-report', onSelect);
  }, [isNativeIOS, visibleReports, allReports]);

  useEffect(() => {
    if (!isNativeIOS) return;
    const postHitZones = () => {
      const bridge = (window as unknown as {
        webkit?: { messageHandlers?: { blobMapHitZones?: { postMessage: (v: unknown) => void } } };
      }).webkit;
      if (!bridge?.messageHandlers?.blobMapHitZones) return;
      const nodes = document.querySelectorAll('.blob-mobile-map .pointer-events-auto');
      const rects = Array.from(nodes)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left, y: r.top, w: r.width, h: r.height };
        })
        .filter(
          (r) =>
            r.w > 0 &&
            r.h > 0 &&
            (r.w < window.innerWidth * 0.96 || r.h < window.innerHeight * 0.72)
        );
      bridge.messageHandlers.blobMapHitZones.postMessage(rects);
    };
    const raf = requestAnimationFrame(postHitZones);
    window.addEventListener('resize', postHitZones);
    const observer = new MutationObserver(() => requestAnimationFrame(postHitZones));
    const root = document.querySelector('.blob-mobile-map');
    if (root) {
      observer.observe(root, { childList: true, subtree: true, attributes: true });
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', postHitZones);
      observer.disconnect();
      const bridge = (window as unknown as {
        webkit?: { messageHandlers?: { blobMapHitZones?: { postMessage: (v: unknown) => void } } };
      }).webkit;
      bridge?.messageHandlers?.blobMapHitZones?.postMessage([]);
    };
  }, [isNativeIOS, selectedReport, mapFilter, language]);

  return (
    <div className={`blob-mobile-map relative isolate z-0 h-full w-full overflow-hidden${isNativeIOS ? ' blob-ios-native-map pointer-events-none bg-transparent' : ''}`}>
      {isNativeIOS ? null : (
      <MapErrorBoundary fallback={staticSafetyFallback}>
        {isIOS ? (
          <AppleMapView
            reports={visibleReports}
            allReports={allReports}
            mapFilter={mapFilter}
            language={language}
            isDark={isDark}
            focusReportId={focusReportId}
            onSelectReport={setSelectedReport}
            handleRef={mapHandleRef}
            mapProperties={{
              mapType: 'standard',
              showsCompass: true,
              showsScale: true,
              showsUserLocation: true,
              showsPointsOfInterest: true,
              isZoomEnabled: true,
              isScrollEnabled: true,
              isRotationEnabled: true,
            }}
          />
        ) : (
          <Suspense fallback={staticSafetyFallback}>
            <StandardMapCanvas
              reports={visibleReports}
              allReports={allReports}
              mapFilter={mapFilter}
              language={language}
              isDark={isDark}
              focusReportId={focusReportId}
              onSelectReport={setSelectedReport}
              handleRef={mapHandleRef}
            />
          </Suspense>
        )}
      </MapErrorBoundary>
      )}

      {/* Top-Left Glisse Liquid Glass SegmentedControl (All · Yours · Community) */}
      <div
        className="pointer-events-auto absolute left-[14px] z-[1000] max-w-[calc(100%-28px)]"
        style={{ top: 'calc(14px + env(safe-area-inset-top, 0px))' }}
      >
        <SegmentedControl
          size="md"
          className="blob-map-segmented"
          value={mapFilter}
          onValueChange={(val) => {
            setMapFilter(val as MapFilter);
            setSelectedReport(null);
          }}
          items={[
            {
              value: 'all',
              label: (
                <span className="flex items-center justify-center gap-[5px]">
                  <span
                    className="h-[7px] w-[7px] shrink-0 rounded-full"
                    style={{ backgroundColor: '#0A84FF' }}
                  />
                  <span className="whitespace-nowrap">{t.all}</span>
                </span>
              ),
            },
            {
              value: 'mine',
              label: (
                <span className="flex items-center justify-center gap-[5px]">
                  <span
                    className="h-[7px] w-[7px] shrink-0 rounded-full"
                    style={{ backgroundColor: isDark ? '#30D158' : '#16A34A' }}
                  />
                  <span className="whitespace-nowrap">{t.yours}</span>
                </span>
              ),
            },
            {
              value: 'community',
              label: (
                <span className="flex items-center justify-center gap-[5px]">
                  <span
                    className="h-[7px] w-[7px] shrink-0 rounded-full border-[1.5px]"
                    style={{ borderColor: isDark ? '#D1D1D6' : '#52525B' }}
                  />
                  <span className="whitespace-nowrap">{t.community}</span>
                </span>
              ),
            },
          ]}
        />
      </div>

      {/* Selected Pin Floating Glisse Glass Card */}
      {selectedReport && (
        <Glass
          variant="regular"
          className="sheet-enter pointer-events-auto !absolute right-[16px] bottom-[calc(96px+env(safe-area-inset-bottom,0px))] left-[16px] z-[1000] flex items-center gap-[12px] rounded-[22px] p-[12px] !bg-white/92 dark:!bg-[#1c1c1e]/92 shadow-[0_6px_24px_rgba(0,0,0,0.16)]"
        >
          {selectedReport.photoDataUrl ? (
            <img
              src={selectedReport.photoDataUrl}
              alt={selectedReport.title}
              className="h-[52px] w-[52px] shrink-0 rounded-[14px] object-cover"
            />
          ) : (
            <div
              className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px]"
              style={{
                backgroundColor:
                  getMapScore(selectedReport.score, selectedReport.status).fill,
              }}
            >
              <LeafFilledIcon
                size={24}
                color={
                  getMapScore(selectedReport.score, selectedReport.status).color
                }
              />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div
              className="truncate text-[15px] font-bold"
              style={{ color: colors.text }}
            >
              {selectedReport.title}
            </div>
            <div className="truncate text-[12.5px]" style={{ color: colors.secondary }}>
              {sanitizePublicUsername(selectedReport.ownerUsername)
                ? `@${sanitizePublicUsername(selectedReport.ownerUsername)} · `
                : ''}
              {selectedReport.date}
              {selectedReport.status === 'cleaned' ? ` · ${t.cleanedStatus}` : ''}
            </div>
            <div className="mt-[2px] text-[12px] font-semibold" style={{ color: GREEN }}>
              Eco impact: {Math.round(Math.max(1.0, Math.min(10.0, 10.5 - selectedReport.score * 0.65)) * 10)} / 100
            </div>
          </div>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedReport(null);
            }}
            aria-label={t.close}
            className="pointer-events-auto relative z-20 flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/[0.08] active:scale-95 dark:bg-white/[0.14]"
          >
            <X size={18} style={{ color: colors.secondary }} />
          </button>
        </Glass>
      )}

      {/* Bottom-Right Floating Locate Me Glisse Glass Circle */}
      <Glass
        variant="regular"
        interactive
        className="pointer-events-auto !absolute right-[16px] bottom-[calc(96px+env(safe-area-inset-bottom,0px))] z-[990] flex h-[48px] w-[48px] items-center justify-center rounded-full !bg-white/88 dark:!bg-[#242c38]/82 shadow-[0_4px_18px_rgba(0,0,0,0.28)] transition-opacity"
        style={{
          opacity: selectedReport ? 0 : 1,
          pointerEvents: selectedReport ? 'none' : 'auto',
        }}
      >
        <button
          type="button"
          aria-label={
            language === 'ro'
              ? 'Centrează harta pe locația mea'
              : 'Center map on my location'
          }
          onClick={handleLocateMe}
          className="flex h-full w-full items-center justify-center rounded-full"
        >
          <Navigation
            size={20}
            color="#30D158"
            fill="#30D158"
            className={locating ? 'animate-pulse' : ''}
          />
        </button>
      </Glass>
    </div>
  );
}
