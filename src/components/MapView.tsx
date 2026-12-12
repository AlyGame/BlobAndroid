import React, { Suspense, useMemo, useRef, useState } from 'react';
import { Navigation, X } from 'lucide-react';
import { Glass, SegmentedControl } from 'glisse';
import { copy, GREEN } from '../copy';
import type { Language, MapFilter, Report, ThemeColors } from '../types';
import { isIOSDevice } from '../utils/platform';
import { AppleMapView, type AppleMapHandle } from './AppleMapView';
import { LeafFilledIcon } from './BlobIcons';
import { OfflineFallbackMap } from './OfflineFallbackMap';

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
  const mapHandleRef = useRef<AppleMapHandle | null>(null);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [locating, setLocating] = useState(false);

  const visibleReports = useMemo(() => {
    const list =
      mapFilter === 'all'
        ? [...reports, ...communityReports]
        : mapFilter === 'mine'
          ? reports
          : communityReports;
    return list.filter((r) => r.status !== 'archived');
  }, [mapFilter, reports, communityReports]);

  const allReports = useMemo(
    () => [...reports, ...communityReports],
    [reports, communityReports]
  );

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      onAlert(
        'Blob',
        language === 'ro'
          ? 'Nu am putut obține locația.'
          : 'Could not get your location.'
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const { latitude, longitude } = position.coords;
        mapHandleRef.current?.setUserLocation(latitude, longitude);
        mapHandleRef.current?.flyToLocation(latitude, longitude, 14.8);
      },
      () => {
        setLocating(false);
        onAlert(
          'Blob',
          language === 'ro'
            ? 'Activează permisiunea de localizare pentru a centra harta.'
            : 'Enable location permission to center the map.'
        );
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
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

  return (
    <div className="blob-mobile-map relative h-full w-full overflow-hidden">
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

      {/* Top-Left Glisse Liquid Glass SegmentedControl (All · Yours · Community) */}
      <div
        className="absolute left-[14px] z-[1000] max-w-[calc(100%-28px)]"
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
          className="sheet-enter !absolute right-[16px] bottom-[calc(96px+env(safe-area-inset-bottom,0px))] left-[16px] z-[1000] flex items-center gap-[12px] rounded-[22px] p-[12px] !bg-white/92 dark:!bg-[#1c1c1e]/92 shadow-[0_6px_24px_rgba(0,0,0,0.16)]"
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
                  selectedReport.status === 'cleaned' || selectedReport.score <= 4
                    ? 'rgba(40, 205, 65, 0.14)'
                    : 'rgba(255, 159, 10, 0.14)',
              }}
            >
              <LeafFilledIcon
                size={24}
                color={
                  selectedReport.status === 'cleaned' || selectedReport.score <= 4
                    ? GREEN
                    : '#FF9F0A'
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
              {selectedReport.ownerUsername ? `@${selectedReport.ownerUsername} · ` : ''}
              {selectedReport.date}
              {selectedReport.status === 'cleaned' ? ` · ${t.cleanedStatus}` : ''}
            </div>
            <div className="mt-[2px] text-[12px] font-semibold" style={{ color: GREEN }}>
              Eco impact: {(10.5 - selectedReport.score * 0.65).toFixed(1)} / 10
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedReport(null)}
            aria-label={t.close}
            className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-black/[0.06] dark:bg-white/[0.1]"
          >
            <X size={16} style={{ color: colors.secondary }} />
          </button>
        </Glass>
      )}

      {/* Bottom-Right Floating Locate Me Glisse Glass Circle */}
      <Glass
        variant="regular"
        interactive
        className="!absolute right-[16px] bottom-[calc(96px+env(safe-area-inset-bottom,0px))] z-[990] flex h-[48px] w-[48px] items-center justify-center rounded-full !bg-white/88 dark:!bg-[#242c38]/82 shadow-[0_4px_18px_rgba(0,0,0,0.28)] transition-opacity"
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
