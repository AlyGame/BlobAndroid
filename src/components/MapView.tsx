import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  type StyleSpecification,
} from 'maplibre-gl';
import { Navigation, X } from 'lucide-react';
import { copy, GREEN } from '../copy';
import type { Language, MapFilter, Report, ThemeColors } from '../types';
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
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const userMarkerRef = useRef<MapLibreMarker | null>(null);
  const currentStyleRef = useRef<string>(isDark ? STYLE_DARK : STYLE_LIGHT);
  const fallbackActiveRef = useRef<boolean>(false);

  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [locating, setLocating] = useState(false);

  const visibleReports = useMemo(() => {
    return mapFilter === 'mine' ? reports : communityReports;
  }, [mapFilter, reports, communityReports]);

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

  // Switch between OpenFreeMap Liberty (light) and Dark styles cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fallbackActiveRef.current) return;

    const targetStyle = isDark ? STYLE_DARK : STYLE_LIGHT;
    if (currentStyleRef.current !== targetStyle) {
      currentStyleRef.current = targetStyle;
      map.setStyle(targetStyle);
    }
  }, [isDark]);

  // Render report markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    visibleReports.forEach((report) => {
      const color =
        report.score <= 4 ? '#28CD41' : report.score <= 7 ? '#FF9F0A' : '#FF3B30';

      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'blob-map-dot cursor-pointer';
      el.style.background = color;
      el.setAttribute('aria-label', report.title);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        setSelectedReport(report);
        map.easeTo({ center: [report.lng, report.lat], duration: 420 });
      });

      const marker = new MapLibreMarker({ element: el, anchor: 'center' })
        .setLngLat([report.lng, report.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });

    // If user has 0 reports in "Ale tale", show current green user pulse dot
    if (mapFilter === 'mine' && visibleReports.length === 0) {
      const dotEl = document.createElement('div');
      dotEl.className = 'blob-user-pulse';
      const fallbackLngLat: [number, number] =
        language === 'ro' ? [26.0911, 44.4362] : [-122.4081, 37.7852];
      const dotMarker = new MapLibreMarker({ element: dotEl, anchor: 'center' })
        .setLngLat(fallbackLngLat)
        .addTo(map);
      markersRef.current.push(dotMarker);
    } else if (mapFilter === 'mine' && visibleReports.length > 1 && !focusReportId) {
      const bounds = new LngLatBounds();
      visibleReports.forEach((r) => bounds.extend([r.lng, r.lat]));
      const spanLat = bounds.getNorth() - bounds.getSouth();
      const spanLng = bounds.getEast() - bounds.getWest();
      if (spanLat < 1 && spanLng < 1) {
        map.fitBounds(bounds, { padding: 70, maxZoom: 13.8, duration: 0 });
      }
    }
  }, [visibleReports, mapFilter, language, focusReportId]);

  // Focus specific report if triggered from Zones sheet
  useEffect(() => {
    if (!focusReportId || !mapRef.current) return;
    const match = [...reports, ...communityReports].find((r) => r.id === focusReportId);
    if (match) {
      setSelectedReport(match);
      mapRef.current.flyTo({ center: [match.lng, match.lat], zoom: 15.5, duration: 600 });
    }
  }, [focusReportId, reports, communityReports]);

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
        const map = mapRef.current;
        if (!map) return;

        userMarkerRef.current?.remove();
        const dotEl = document.createElement('div');
        dotEl.className = 'blob-user-pulse';
        userMarkerRef.current = new MapLibreMarker({ element: dotEl, anchor: 'center' })
          .setLngLat([longitude, latitude])
          .addTo(map);

        map.flyTo({ center: [longitude, latitude], zoom: 14.8, duration: 700 });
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
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-Left Compact Floating Glass Pill */}
      <div
        className="absolute top-[14px] left-[16px] z-[1000] inline-flex h-[42px] items-center gap-[2px] rounded-full p-[4px] shadow-[0_6px_22px_rgba(0,0,0,0.12)] backdrop-blur-xl"
        style={{
          backgroundColor: isDark ? 'rgba(28, 28, 30, 0.85)' : 'rgba(255, 255, 255, 0.88)',
          border: isDark
            ? '1px solid rgba(255, 255, 255, 0.14)'
            : '1px solid rgba(255, 255, 255, 0.9)',
        }}
        role="tablist"
      >
        {(
          [
            ['mine', t.yours],
            ['community', t.community],
          ] as const
        ).map(([key, label]) => {
          const active = mapFilter === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setMapFilter(key);
                setSelectedReport(null);
              }}
              className="flex h-[34px] items-center gap-[6px] rounded-full px-[12px] text-[13.5px] transition-all duration-200 active:scale-95"
              style={{
                backgroundColor: active
                  ? isDark
                    ? 'rgba(255, 255, 255, 0.14)'
                    : 'rgba(0, 0, 0, 0.06)'
                  : 'transparent',
                color: active ? colors.text : colors.secondary,
                fontWeight: active ? 600 : 500,
              }}
            >
              {key === 'mine' ? (
                <span
                  className="h-[7px] w-[7px] rounded-full"
                  style={{ backgroundColor: GREEN }}
                />
              ) : (
                <span
                  className="h-[8px] w-[8px] rounded-full border-[1.5px]"
                  style={{ borderColor: active ? colors.text : '#7C7C82' }}
                />
              )}
              <span className="whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Selected Pin Floating Card */}
      {selectedReport && (
        <div
          className="sheet-enter absolute right-[16px] bottom-[106px] left-[16px] z-[1000] flex items-center gap-[12px] rounded-[22px] p-[12px] shadow-[0_10px_28px_rgba(0,0,0,0.16)] backdrop-blur-xl"
          style={{
            backgroundColor: isDark ? 'rgba(28, 28, 30, 0.92)' : 'rgba(255, 255, 255, 0.94)',
            border: isDark
              ? '1px solid rgba(255,255,255,0.12)'
              : '1px solid rgba(255,255,255,0.9)',
          }}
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
                  selectedReport.score <= 4
                    ? 'rgba(40, 205, 65, 0.14)'
                    : 'rgba(255, 159, 10, 0.14)',
              }}
            >
              <LeafFilledIcon
                size={24}
                color={selectedReport.score <= 4 ? GREEN : '#FF9F0A'}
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
        </div>
      )}

      {/* Bottom-Right Floating Locate Me Circle */}
      <button
        type="button"
        aria-label={
          language === 'ro'
            ? 'Centrează harta pe locația mea'
            : 'Center map on my location'
        }
        onClick={handleLocateMe}
        className="absolute right-[16px] bottom-[106px] z-[990] flex h-[50px] w-[50px] items-center justify-center rounded-full shadow-[0_6px_20px_rgba(0,0,0,0.16)] backdrop-blur-xl transition-transform active:scale-90"
        style={{
          backgroundColor: isDark ? 'rgba(28, 28, 30, 0.92)' : 'rgba(255, 255, 255, 0.94)',
          border: isDark
            ? '1px solid rgba(255,255,255,0.12)'
            : '1px solid rgba(255,255,255,0.9)',
          opacity: selectedReport ? 0 : 1,
          pointerEvents: selectedReport ? 'none' : 'auto',
        }}
      >
        <Navigation
          size={20}
          color={GREEN}
          fill={GREEN}
          className={locating ? 'animate-pulse' : ''}
        />
      </button>
    </div>
  );
}
