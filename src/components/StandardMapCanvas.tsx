import React, { useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  type StyleSpecification,
} from 'maplibre-gl';
import type { Language, MapFilter, Report } from '../types';
import type { AppleMapHandle } from './AppleMapView';
import { OfflineFallbackMap } from './OfflineFallbackMap';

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

function buildOfflineStandardVectorStyle(dark: boolean): StyleSpecification {
  const landBg = dark ? '#1B2432' : '#ECEFE9';
  const parkFill = dark ? '#142E27' : '#CFE9CA';
  const waterColor = dark ? '#0F1824' : '#A9D6F5';
  const roadMajor = dark ? '#2D3A4B' : '#FFFFFF';
  const roadCasing = dark ? '#1E2836' : '#D8D4C9';

  return {
    version: 8,
    sources: {
      'std-offline-parks': {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [26.074, 44.462],
                    [26.091, 44.462],
                    [26.091, 44.477],
                    [26.074, 44.477],
                    [26.074, 44.462],
                  ],
                ],
              },
            },
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [-122.495, 37.764],
                    [-122.454, 37.764],
                    [-122.454, 37.775],
                    [-122.495, 37.775],
                    [-122.495, 37.764],
                  ],
                ],
              },
            },
          ],
        },
      },
      'std-offline-water': {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [26.04, 44.442],
                  [26.075, 44.437],
                  [26.102, 44.429],
                  [26.14, 44.416],
                ],
              },
            },
          ],
        },
      },
      'std-offline-roads': {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [26.05, 44.436],
                  [26.15, 44.436],
                ],
              },
            },
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [26.098, 44.405],
                  [26.098, 44.485],
                ],
              },
            },
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-122.46, 37.775],
                  [-122.38, 37.795],
                ],
              },
            },
          ],
        },
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': landBg },
      },
      {
        id: 'parks',
        type: 'fill',
        source: 'std-offline-parks',
        paint: { 'fill-color': parkFill, 'fill-opacity': 0.9 },
      },
      {
        id: 'water-line',
        type: 'line',
        source: 'std-offline-water',
        paint: { 'line-color': waterColor, 'line-width': 12 },
      },
      {
        id: 'road-casing',
        type: 'line',
        source: 'std-offline-roads',
        paint: { 'line-color': roadCasing, 'line-width': 9 },
      },
      {
        id: 'road-core',
        type: 'line',
        source: 'std-offline-roads',
        paint: { 'line-color': roadMajor, 'line-width': 6 },
      },
    ],
  };
}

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
  const fallbackTierRef = useRef<0 | 1 | 2>(0); // 0=openfreemap, 1=osm, 2=offline vector
  const [useStaticFallback, setUseStaticFallback] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
    const initialLat = reports[0]?.lat ?? (language === 'ro' ? 44.4362 : 37.7852);
    const initialLng = reports[0]?.lng ?? (language === 'ro' ? 26.0911 : -122.4081);
    const initialStyle = isDark ? STYLE_DARK : STYLE_LIGHT;
    currentStyleRef.current = initialStyle;
    fallbackTierRef.current = isOfflineNow ? 2 : 0;

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style: isOfflineNow ? buildOfflineStandardVectorStyle(isDark) : initialStyle,
        center: [initialLng, initialLat],
        zoom: 12.2,
        attributionControl: false,
      });
    } catch {
      setUseStaticFallback(true);
      return;
    }

    map.addControl(
      new AttributionControl({
        compact: true,
      }),
      'bottom-left'
    );

    let styleLoaded = isOfflineNow;
    const activateOfflineStyle = () => {
      if (fallbackTierRef.current === 2) return;
      fallbackTierRef.current = 2;
      try {
        map.setStyle(buildOfflineStandardVectorStyle(isDark));
      } catch {
        setUseStaticFallback(true);
      }
    };

    map.once('load', () => {
      styleLoaded = true;
    });
    map.once('styledata', () => {
      styleLoaded = true;
    });

    map.on('error', () => {
      if (fallbackTierRef.current === 0) {
        fallbackTierRef.current = 1;
        styleLoaded = false;
        try {
          map.setStyle(OSM_RASTER_FALLBACK_STYLE);
        } catch {
          activateOfflineStyle();
        }
        return;
      }
      if (fallbackTierRef.current === 1 && !styleLoaded) {
        activateOfflineStyle();
      }
    });

    const offlineTimer = window.setTimeout(() => {
      if (!styleLoaded) {
        activateOfflineStyle();
      }
    }, 4500);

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
      window.clearTimeout(offlineTimer);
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
    if (!map) return;

    if (fallbackTierRef.current === 2) {
      map.setStyle(buildOfflineStandardVectorStyle(isDark));
      return;
    }
    if (fallbackTierRef.current === 1) return;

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
      const eco10 = Math.max(1.0, Math.min(10.0, 10.5 - report.score * 0.65));
      const eco100 = Math.round(eco10 * 10);
      const isClean = report.status === 'cleaned' || eco10 >= 7.5;
      const color = isClean ? '#30D158' : eco10 >= 6.0 ? '#FF9F0A' : '#FF453A';
      const haloBg = isClean
        ? 'rgba(48, 209, 88, 0.16)'
        : eco10 >= 6.0
          ? 'rgba(255, 159, 10, 0.18)'
          : 'rgba(255, 69, 58, 0.22)';
      const haloBorder = isClean
        ? 'rgba(48, 209, 88, 0.34)'
        : eco10 >= 6.0
          ? 'rgba(255, 159, 10, 0.36)'
          : 'rgba(255, 69, 58, 0.36)';

      const nearbyCount = reports.filter(
        (other) =>
          Math.abs(other.lat - report.lat) < 0.015 &&
          Math.abs(other.lng - report.lng) < 0.015
      ).length;

      const wrap = document.createElement('div');
      wrap.className = 'blob-map-marker-wrap';

      const zone = document.createElement('span');
      zone.className = 'blob-map-zone';
      zone.style.backgroundColor = haloBg;
      zone.style.borderColor = haloBorder;

      const pinStack = document.createElement('div');
      pinStack.className = 'blob-map-pin-stack';

      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'blob-map-badge';
      badge.style.backgroundColor = color;
      badge.textContent = String(eco100);
      badge.setAttribute('aria-label', `${report.title}, ${eco100}/100`);
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectReport(report);
        map.easeTo({ center: [report.lng, report.lat], duration: 420 });
      });

      if (nearbyCount > 1) {
        const countBadge = document.createElement('span');
        countBadge.className = 'blob-map-cluster-count';
        countBadge.textContent = String(nearbyCount);
        badge.appendChild(countBadge);
      }

      const stem = document.createElement('span');
      stem.className = 'blob-map-stem';

      pinStack.appendChild(badge);
      pinStack.appendChild(stem);
      wrap.appendChild(zone);
      wrap.appendChild(pinStack);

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

  if (useStaticFallback) {
    return (
      <OfflineFallbackMap
        variant="standard"
        reports={reports}
        allReports={allReports}
        mapFilter={mapFilter}
        language={language}
        isDark={isDark}
        focusReportId={focusReportId}
        onSelectReport={onSelectReport}
        handleRef={handleRef}
      />
    );
  }

  return <div ref={containerRef} data-map-provider="standard-map" className="h-full w-full" />;
}
export default StandardMapCanvas;
