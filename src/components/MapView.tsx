import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  type StyleSpecification,
} from 'maplibre-gl';
import { Navigation, X } from 'lucide-react';
import { Glass, SegmentedControl } from 'glisse';
import { copy, GREEN } from '../copy';
import type { Language, MapFilter, Report, ThemeColors } from '../types';
import { isIOSDevice } from '../utils/platform';
import { AppleMapView, type AppleMapHandle } from './AppleMapView';
import { LeafFilledIcon } from './BlobIcons';

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';

const OSM_RASTER_FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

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

type CanvasProps = {
  reports: Report[];
  allReports: Report[];
  mapFilter: MapFilter;
  language: Language;
  isDark: boolean;
  focusReportId?: string | null;
  onSelectReport: (report: Report | null) => void;
  handleRef: React.MutableRefObject<AppleMapHandle | null>;
};

function StandardMapCanvas({
  reports,
  allReports,
  mapFilter,
  language,
  isDark,
  focusReportId,
  onSelectReport,
  handleRef,
}: CanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const userMarkerRef = useRef<MapLibreMarker | null>(null);
  const currentStyleRef = useRef<string>(isDark ? STYLE_DARK : STYLE_LIGHT);
  const fallbackActiveRef = useRef<boolean>(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = reports[0]?.lat ?? (language === 'ro' ? 44.4362 : 37.7852);
    const initialLng = reports[0]?.lng ?? (language === 'ro' ? 26.0911 : -122.4081);
    const initialStyle = isDark ? STYLE_DARK : STYLE_LIGHT;
    currentStyleRef.current = initialStyle;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: initialStyle,
      center: [initialLng, initialLat],
      zoom: 12.2,
      attributionControl: false,
    });

    map.addControl(
      new AttributionControl({
        compact: true,
      }),
      'bottom-left'
    );

    map.on('error', () => {
      if (fallbackActiveRef.current) return;
      fallbackActiveRef.current = true;
      map.setStyle(OSM_RASTER_FALLBACK_STYLE);
    });

    mapRef.current = map;

    handleRef.current = {
      flyToLocation: (lat, lng, zoom = 14.8) => {
        map.flyTo({ center: [lng, lat], zoom, duration: 700 });
      },
      setUserLocation: (lat, lng) => {
        userMarkerRef.current?.remove();
        const dotEl = document.createElement('div');
        dotEl.className = 'blob-user-pulse';
        userMarkerRef.current = new MapLibreMarker({ element: dotEl, anchor: 'center' })
          .setLngLat([lng, lat])
          .addTo(map);
      },
    };

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerRef.current);

    const resizeTimer = window.setTimeout(() => {
      map.resize();
    }, 120);

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || fallbackActiveRef.current) return;

    const targetStyle = isDark ? STYLE_DARK : STYLE_LIGHT;
    if (currentStyleRef.current !== targetStyle) {
      currentStyleRef.current = targetStyle;
      map.setStyle(targetStyle);
    }
  }, [isDark]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    reports.forEach((report) => {
      const isCleaned = report.status === 'cleaned';
      const color = isCleaned
        ? '#28CD41'
        : report.score <= 4
          ? '#28CD41'
          : report.score <= 7
            ? '#FF9F0A'
            : '#FF3B30';

      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'blob-map-dot cursor-pointer';
      el.style.background = color;
      el.setAttribute('aria-label', report.title);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectReport(report);
        map.easeTo({ center: [report.lng, report.lat], duration: 420 });
      });

      const marker = new MapLibreMarker({ element: el, anchor: 'center' })
        .setLngLat([report.lng, report.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });

    if (mapFilter === 'mine' && reports.length === 0) {
      const dotEl = document.createElement('div');
      dotEl.className = 'blob-user-pulse';
      const fallbackLngLat: [number, number] =
        language === 'ro' ? [26.0911, 44.4362] : [-122.4081, 37.7852];
      const dotMarker = new MapLibreMarker({ element: dotEl, anchor: 'center' })
        .setLngLat(fallbackLngLat)
        .addTo(map);
      markersRef.current.push(dotMarker);
    } else if (mapFilter === 'mine' && reports.length > 1 && !focusReportId) {
      const bounds = new LngLatBounds();
      reports.forEach((r) => bounds.extend([r.lng, r.lat]));
      const spanLat = bounds.getNorth() - bounds.getSouth();
      const spanLng = bounds.getEast() - bounds.getWest();
      if (spanLat < 1 && spanLng < 1) {
        map.fitBounds(bounds, { padding: 70, maxZoom: 13.8, duration: 0 });
      }
    }
  }, [reports, mapFilter, language, focusReportId, onSelectReport]);

  useEffect(() => {
    if (!focusReportId || !mapRef.current) return;
    const match = allReports.find((r) => r.id === focusReportId);
    if (match) {
      onSelectReport(match);
      mapRef.current.flyTo({ center: [match.lng, match.lat], zoom: 15.5, duration: 600 });
    }
  }, [focusReportId, allReports, onSelectReport]);

  return <div ref={containerRef} data-map-provider="standard-map" className="h-full w-full" />;
}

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
    const list = mapFilter === 'mine' ? reports : communityReports;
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

  return (
    <div className="blob-mobile-map relative h-full w-full overflow-hidden">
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
      )}

      {/* Top-Left Glisse Liquid Glass SegmentedControl */}
      <div
        className="absolute left-[16px] z-[1000] max-w-[calc(100%-32px)]"
        style={{ top: 'calc(14px + env(safe-area-inset-top, 0px))' }}
      >
        <SegmentedControl
          size="lg"
          className="blob-map-segmented"
          value={mapFilter}
          onValueChange={(val) => {
            setMapFilter(val as MapFilter);
            setSelectedReport(null);
          }}
          items={[
            {
              value: 'mine',
              label: (
                <span className="flex items-center justify-center gap-[6px]">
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
                <span className="flex items-center justify-center gap-[6px]">
                  <span
                    className="h-[8px] w-[8px] shrink-0 rounded-full border-[1.5px]"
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
          className="sheet-enter !absolute right-[16px] bottom-[calc(96px+env(safe-area-inset-bottom,0px))] left-[16px] z-[1000] flex items-center gap-[12px] rounded-[22px] p-[12px] !bg-white/90 dark:!bg-[#1c1c1e]/90 shadow-[0_6px_24px_rgba(0,0,0,0.14)]"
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
            className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full bg-black/[0.06] dark:bg-white/[0.1]"
          >
            <X size={16} style={{ color: colors.secondary }} />
          </button>
        </Glass>
      )}

      {/* Bottom-Right Floating Locate Me Glisse Glass Circle */}
      <Glass
        variant="regular"
        interactive
        className="!absolute right-[16px] bottom-[calc(96px+env(safe-area-inset-bottom,0px))] z-[990] flex h-[50px] w-[50px] items-center justify-center rounded-full !bg-white/90 dark:!bg-[#1c1c1e]/90 shadow-[0_4px_18px_rgba(0,0,0,0.14)] transition-opacity"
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
            color={GREEN}
            fill={GREEN}
            className={locating ? 'animate-pulse' : ''}
          />
        </button>
      </Glass>
    </div>
  );
}
