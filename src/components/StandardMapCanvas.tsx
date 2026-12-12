import React, { useEffect, useRef } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  type StyleSpecification,
} from 'maplibre-gl';
import type { Language, MapFilter, Report } from '../types';
import type { AppleMapHandle } from './AppleMapView';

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
  allReports: Report[];
  mapFilter: MapFilter;
  language: Language;
  isDark: boolean;
  focusReportId?: string | null;
  onSelectReport: (report: Report | null) => void;
  handleRef: React.MutableRefObject<AppleMapHandle | null>;
};

export function StandardMapCanvas({
  reports,
  allReports,
  mapFilter,
  language,
  isDark,
  focusReportId,
  onSelectReport,
  handleRef,
}: Props) {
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
      const isClean = report.status === 'cleaned' || report.score <= 4;
      const color = isClean ? '#28CD41' : report.score <= 7 ? '#FF9F0A' : '#FF3B30';
      const haloBg = isClean
        ? 'rgba(40, 205, 65, 0.16)'
        : report.score <= 7
          ? 'rgba(255, 159, 10, 0.18)'
          : 'rgba(255, 59, 48, 0.18)';
      const haloBorder = isClean
        ? 'rgba(40, 205, 65, 0.38)'
        : report.score <= 7
          ? 'rgba(255, 159, 10, 0.42)'
          : 'rgba(255, 59, 48, 0.42)';

      const wrap = document.createElement('div');
      wrap.className = 'blob-map-marker-wrap';

      const zone = document.createElement('span');
      zone.className = 'blob-map-zone';
      zone.style.backgroundColor = haloBg;
      zone.style.borderColor = haloBorder;

      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'blob-map-badge';
      badge.style.backgroundColor = color;
      badge.textContent = String(report.score);
      badge.setAttribute('aria-label', `${report.title}, ${report.score}/10`);
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectReport(report);
        map.easeTo({ center: [report.lng, report.lat], duration: 420 });
      });

      wrap.appendChild(zone);
      wrap.appendChild(badge);

      const marker = new MapLibreMarker({ element: wrap, anchor: 'center' })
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
    } else if (reports.length > 0 && !focusReportId) {
      const cluster =
        reports.length > 1
          ? reports.filter((r) => (language === 'ro' ? r.lng > 0 : r.lng < 0))
          : reports;
      const targetReports = cluster.length > 0 ? cluster : reports;
      if (targetReports.length > 1) {
        const bounds = new LngLatBounds();
        targetReports.forEach((r) => bounds.extend([r.lng, r.lat]));
        const spanLat = bounds.getNorth() - bounds.getSouth();
        const spanLng = bounds.getEast() - bounds.getWest();
        if (spanLat < 1 && spanLng < 1) {
          map.fitBounds(bounds, { padding: 72, maxZoom: 13.8, duration: 0 });
        }
      } else {
        map.easeTo({
          center: [targetReports[0].lng, targetReports[0].lat],
          zoom: 13.4,
          duration: 320,
        });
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
export default StandardMapCanvas;
