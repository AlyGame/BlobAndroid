import Supercluster from 'supercluster';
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
import { getDevicePosition } from '../services/nativeLocation';
import { isAndroidDevice } from '../utils/platform';
import { getMapScore } from '../utils/mapScore';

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
  const framedRef = useRef(false);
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
      const isAndroid = isAndroidDevice();
      map = new MapLibreMap({
        container: containerRef.current,
        style: isOfflineNow ? buildOfflineStandardVectorStyle(isDark) : initialStyle,
        center: [initialLng, initialLat],
        zoom: 12.2,
        attributionControl: false,
        fadeDuration: 0,
        interactive: true,
        scrollZoom: true,
        boxZoom: true,
        doubleClickZoom: true,
        dragPan: true,
        touchZoomRotate: true,
        maxPitch: 0,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        renderWorldCopies: !isAndroid,
        ...(isAndroid ? { pixelRatio: Math.min(window.devicePixelRatio || 1, 2.5) } : {}),
        maxTileCacheSize: isAndroid ? 16 : 24,
        canvasContextAttributes: {
          antialias: false,
          preserveDrawingBuffer: false,
        },
      });
    } catch {
      setUseStaticFallback(true);
      return;
    }

    map.touchZoomRotate.disableRotation();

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

    // Immediately focus on the user's location using native OS geolocation (fast cached lookup)
    let cancelledLoc = false;
    void getDevicePosition(3000)
      .then((pos) => {
        if (cancelledLoc || !mapRef.current) return;
        const { latitude, longitude } = pos;
        handleRef.current?.setUserLocation(latitude, longitude);
        if (!focusReportId && !framedRef.current) {
          mapRef.current.jumpTo({ center: [longitude, latitude], zoom: 14.2 });
        }
      })
      .catch(() => {
        // Keep default center silently if permission denied
      });

    handleRef.current = {
      flyToLocation: (lat, lng, zoom = 14.8) => {
        map.flyTo({ center: [lng, lat], zoom, duration: 700 });
      },
      setUserLocation: (lat, lng) => {
        userMarkerRef.current?.remove();
        const dotEl = document.createElement('div');
        dotEl.className = 'blob-user-pulse';
        userMarkerRef.current = new MapLibreMarker({ element: dotEl, anchor: 'center', subpixelPositioning: true })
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
      cancelledLoc = true;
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

const CLUSTER_MAX_ZOOM = 17;
type PointProps = { report: Report };
type ClusterProps = { scoreSum: number };

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const index = new Supercluster<PointProps, ClusterProps>({
      radius: 56,
      maxZoom: CLUSTER_MAX_ZOOM,
      extent: 512,
      map: p => ({ scoreSum: p.report.score }),
      reduce: (a, p) => { a.scoreSum += p.scoreSum; },
    });
    index.load(reports.filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lng)
      && Math.abs(r.lat) <= 90 && Math.abs(r.lng) <= 180).map(report => ({
        type: 'Feature' as const, properties: { report },
        geometry: { type: 'Point' as const, coordinates: [report.lng, report.lat] },
      })));
    const zones: { el: HTMLElement; lat: number }[] = [];
    const updateZones = () => {
      zones.forEach(({ el, lat }) => {
        const mpp = 78271.517 * Math.cos(lat * Math.PI / 180) / Math.pow(2, map.getZoom());
        const d = Math.round(280 / Math.max(mpp, 0.01));
        el.style.display = d < 22 ? 'none' : 'block';
        el.style.width = el.style.height = `${Math.min(220, d)}px`;
      });
    };
    const clear = () => {
      markersRef.current.forEach(m => m.remove());
      markersRef.current = [];
      zones.length = 0;
    };
    const render = () => {
      clear();
      const bounds = map.getBounds();
      const features = index.getClusters(
        [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
        Math.min(CLUSTER_MAX_ZOOM + 1, Math.max(0, Math.floor(map.getZoom())))
      );
      features.sort((a, b) => b.geometry.coordinates[1] - a.geometry.coordinates[1]);
      features.forEach((f, i) => {
        const [lng, lat] = f.geometry.coordinates;
        const props = f.properties;
        const cluster = 'cluster' in props && props.cluster;
        const count = cluster ? props.point_count : 1;
        const report = cluster ? undefined : (props as PointProps).report;
        const score = cluster ? props.scoreSum / count : report!.score;
        const style = getMapScore(score, report?.status);
        if (!cluster) {
          const el = document.createElement('div');
          el.className = 'blob-map-zone-marker';
          const halo = document.createElement('div');
          halo.className = 'blob-map-zone';
          halo.style.backgroundColor = style.fill;
          halo.style.borderColor = style.border;
          el.appendChild(halo);
          zones.push({ el, lat });
          markersRef.current.push(new MapLibreMarker({ element: el, anchor: 'center', subpixelPositioning: true })
            .setLngLat([lng, lat]).addTo(map));
        }
        const stack = document.createElement('div');
        stack.className = 'blob-map-pin-stack blob-map-coordinate-pin';
        stack.style.zIndex = String(i + 1);
        const badge = document.createElement('button');
        badge.type = 'button';
        badge.className = 'blob-map-badge';
        badge.style.backgroundColor = style.color;
        badge.textContent = String(style.eco100);
        badge.setAttribute('aria-label', cluster ? `${count} scans, ${style.eco100}/100` : `${report!.title}, ${style.eco100}/100`);
        if (cluster) {
          const size = 34 + Math.min(14, Math.round(Math.log2(count) * 3));
          badge.style.minWidth = badge.style.height = `${size}px`;
          const counter = document.createElement('span');
          counter.className = 'blob-map-cluster-count';
          counter.textContent = count > 99 ? '99+' : String(count);
          badge.appendChild(counter);
        }
        badge.addEventListener('click', e => {
          e.stopPropagation();
          if (cluster) {
            const zoom = index.getClusterExpansionZoom(props.cluster_id);
            if (zoom > CLUSTER_MAX_ZOOM) {
              const worst = index.getLeaves(props.cluster_id, Infinity)
                .reduce((a, b) => a.properties.report.score >= b.properties.report.score ? a : b);
              onSelectReport(worst.properties.report);
              map.easeTo({ center: [lng, lat], duration: 420 });
            } else {
              map.easeTo({ center: [lng, lat], zoom: zoom + 0.2, duration: 450 });
            }
          } else {
            onSelectReport(report!);
            map.easeTo({ center: [lng, lat], duration: 420 });
          }
        });
        const stem = document.createElement('span');
        stem.className = 'blob-map-stem';
        stack.append(badge, stem);
        markersRef.current.push(new MapLibreMarker({ element: stack, anchor: 'bottom', subpixelPositioning: true })
          .setLngLat([lng, lat]).addTo(map));
      });
      updateZones();
    };
    render();
    map.on('moveend', render);
    map.on('zoom', updateZones);
    return () => {
      map.off('moveend', render);
      map.off('zoom', updateZones);
      clear();
    };
  }, [reports, onSelectReport]);

  // Frame nearby reports once when the map first receives data. User gestures
  // retain control of the camera after that.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || framedRef.current || focusReportId) return;
    const valid = reports.filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lng)
      && Math.abs(r.lat) <= 90 && Math.abs(r.lng) <= 180);
    if (!valid.length) return;
    framedRef.current = true;
    const origin = valid[0];
    const nearby = valid.filter(r => Math.abs(r.lat - origin.lat) < 0.5
      && Math.abs(r.lng - origin.lng) < 0.5);
    if (nearby.length > 1) {
      const bounds = new LngLatBounds();
      nearby.forEach(r => bounds.extend([r.lng, r.lat]));
      map.fitBounds(bounds, { padding: 72, maxZoom: 14, duration: 0 });
    } else {
      map.jumpTo({ center: [origin.lng, origin.lat], zoom: 14 });
    }
  }, [reports, focusReportId]);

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

  return <div ref={containerRef} data-map-provider="standard-map" className="h-full w-full touch-none" />;
}
export default StandardMapCanvas;
