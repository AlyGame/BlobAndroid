import React, { useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  NavigationControl,
  ScaleControl,
  type StyleSpecification,
} from 'maplibre-gl';
import { getRuntimeConfig } from '../config/runtimeConfig';
import type { Language, MapFilter, Report } from '../types';
import { OfflineFallbackMap } from './OfflineFallbackMap';

export type AppleMapType = 'standard' | 'mutedStandard' | 'satellite' | 'hybrid';

export type AppleMapProperties = {
  mapType?: AppleMapType;
  showsCompass?: boolean;
  showsScale?: boolean;
  showsUserLocation?: boolean;
  showsPointsOfInterest?: boolean;
  showsTraffic?: boolean;
  isZoomEnabled?: boolean;
  isScrollEnabled?: boolean;
  isRotationEnabled?: boolean;
};

export type AppleMapHandle = {
  flyToLocation: (lat: number, lng: number, zoom?: number) => void;
  setUserLocation: (lat: number, lng: number) => void;
};

type Props = {
  reports: Report[];
  allReports: Report[];
  mapFilter: MapFilter;
  language: Language;
  isDark: boolean;
  focusReportId?: string | null;
  onSelectReport: (report: Report | null) => void;
  mapProperties?: AppleMapProperties;
  handleRef?: React.MutableRefObject<AppleMapHandle | null>;
};

// Apple Maps-inspired cartographic vector styles (no OpenStreetMap raster tiles or fallback)
const APPLE_VECTOR_LIGHT = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
const APPLE_VECTOR_DARK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

function buildOfflineAppleVectorStyle(dark: boolean): StyleSpecification {
  const landBg = dark ? '#1B2432' : '#EFECE4';
  const parkFill = dark ? '#142E27' : '#CFE9CA';
  const waterColor = dark ? '#0F1824' : '#A9D6F5';
  const roadMajor = dark ? '#2D3A4B' : '#FFFFFF';
  const roadCasing = dark ? '#1E2836' : '#DCD8CE';

  return {
    version: 8,
    sources: {
      'apple-offline-parks': {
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
                    [26.085, 44.432],
                    [26.095, 44.432],
                    [26.095, 44.438],
                    [26.085, 44.438],
                    [26.085, 44.432],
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
      'apple-offline-water': {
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
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [-122.52, 37.805],
                    [-122.36, 37.805],
                    [-122.36, 37.84],
                    [-122.52, 37.84],
                    [-122.52, 37.805],
                  ],
                ],
              },
            },
          ],
        },
      },
      'apple-offline-roads': {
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
                  [26.065, 44.415],
                  [26.135, 44.468],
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
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-122.42, 37.745],
                  [-122.41, 37.81],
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
        source: 'apple-offline-parks',
        paint: { 'fill-color': parkFill, 'fill-opacity': 0.9 },
      },
      {
        id: 'water-line',
        type: 'line',
        source: 'apple-offline-water',
        filter: ['==', '$type', 'LineString'],
        paint: { 'line-color': waterColor, 'line-width': 12 },
      },
      {
        id: 'water-poly',
        type: 'fill',
        source: 'apple-offline-water',
        filter: ['==', '$type', 'Polygon'],
        paint: { 'fill-color': waterColor },
      },
      {
        id: 'road-casing',
        type: 'line',
        source: 'apple-offline-roads',
        paint: { 'line-color': roadCasing, 'line-width': 9 },
      },
      {
        id: 'road-core',
        type: 'line',
        source: 'apple-offline-roads',
        paint: { 'line-color': roadMajor, 'line-width': 6 },
      },
    ],
  };
}

declare global {
  interface Window {
    mapkit?: {
      init: (options: {
        authorizationCallback: (done: (token: string) => void) => void;
        language?: string;
      }) => void;
      Map: {
        new (
          element: HTMLElement,
          options: {
            center?: unknown;
            region?: unknown;
            mapType?: string;
            colorScheme?: string;
            showsCompass?: string;
            showsScale?: string;
            showsUserLocation?: boolean;
            showsUserLocationControl?: boolean;
            showsMapTypeControl?: boolean;
            showsPointsOfInterest?: boolean;
            showsTraffic?: boolean;
            isZoomEnabled?: boolean;
            isScrollEnabled?: boolean;
            isRotationEnabled?: boolean;
          }
        ): MapKitMapInstance;
        MapTypes: {
          Standard: string;
          MutedStandard: string;
          Satellite: string;
          Hybrid: string;
        };
        ColorSchemes: {
          Light: string;
          Dark: string;
        };
      };
      Coordinate: new (latitude: number, longitude: number) => unknown;
      CoordinateSpan: new (latitudeDelta: number, longitudeDelta: number) => unknown;
      CoordinateRegion: new (center: unknown, span: unknown) => unknown;
      MarkerAnnotation: new (
        coordinate: unknown,
        options?: {
          color?: string;
          glyphColor?: string;
          glyphText?: string;
          title?: string;
          subtitle?: string;
          data?: unknown;
        }
      ) => MapKitAnnotationInstance;
      FeatureVisibility: {
        Adaptive: string;
        Hidden: string;
        Visible: string;
      };
    };
  }
}

type MapKitAnnotationInstance = {
  data?: unknown;
};

type MapKitMapInstance = {
  colorScheme: string;
  mapType: string;
  showsCompass: string;
  showsScale: string;
  showsUserLocation: boolean;
  showsPointsOfInterest: boolean;
  showsTraffic: boolean;
  isZoomEnabled: boolean;
  isScrollEnabled: boolean;
  isRotationEnabled: boolean;
  annotations: MapKitAnnotationInstance[];
  addAnnotation: (annotation: MapKitAnnotationInstance) => void;
  addAnnotations: (annotations: MapKitAnnotationInstance[]) => void;
  removeAnnotations: (annotations: MapKitAnnotationInstance[]) => void;
  setCenterAnimated: (coordinate: unknown, animate?: boolean) => void;
  setRegionAnimated: (region: unknown, animate?: boolean) => void;
  showItems: (items: unknown[], options?: { animate?: boolean; padding?: unknown }) => void;
  addEventListener: (event: string, listener: (e: { annotation?: MapKitAnnotationInstance }) => void) => void;
  destroy: () => void;
};

let mapKitScriptPromise: Promise<boolean> | null = null;
let mapKitInitialized = false;

function loadMapKitJS(token: string, language: Language): Promise<boolean> {
  if (!token || typeof document === 'undefined') return Promise.resolve(false);
  if (typeof navigator !== 'undefined' && navigator.onLine === false && !window.mapkit) {
    return Promise.resolve(false);
  }
  if (window.mapkit) {
    try {
      if (!mapKitInitialized) {
        window.mapkit.init({
          authorizationCallback: (done) => done(token),
          language: language === 'ro' ? 'ro-RO' : 'en-US',
        });
        mapKitInitialized = true;
      }
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }
  if (mapKitScriptPromise) return mapKitScriptPromise;

  mapKitScriptPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (!ok) {
        mapKitScriptPromise = null;
      }
      resolve(ok);
    };

    const timeoutId = window.setTimeout(() => finish(false), 4000);

    const script = document.createElement('script');
    script.src = 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js';
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => {
      if (!window.mapkit) {
        finish(false);
        return;
      }
      try {
        if (!mapKitInitialized) {
          window.mapkit.init({
            authorizationCallback: (done) => done(token),
            language: language === 'ro' ? 'ro-RO' : 'en-US',
          });
          mapKitInitialized = true;
        }
        finish(true);
      } catch {
        finish(false);
      }
    };
    script.onerror = () => finish(false);
    document.head.appendChild(script);
  });

  return mapKitScriptPromise;
}

function getReportPinColor(report: Report): string {
  const eco10 = Math.max(1.0, Math.min(10.0, 10.5 - report.score * 0.65));
  if (report.status === 'cleaned' || eco10 >= 7.5) return '#30D158';
  if (eco10 >= 6.0) return '#FF9F0A';
  return '#FF453A';
}

function getReportHaloColors(report: Report): { fill: string; border: string } {
  const eco10 = Math.max(1.0, Math.min(10.0, 10.5 - report.score * 0.65));
  const isClean = report.status === 'cleaned' || eco10 >= 7.5;
  if (isClean) {
    return { fill: 'rgba(48, 209, 88, 0.16)', border: 'rgba(48, 209, 88, 0.34)' };
  }
  if (eco10 >= 6.0) {
    return { fill: 'rgba(255, 159, 10, 0.18)', border: 'rgba(255, 159, 10, 0.36)' };
  }
  return { fill: 'rgba(255, 69, 58, 0.22)', border: 'rgba(255, 69, 58, 0.36)' };
}

export function AppleMapView({
  reports,
  allReports,
  mapFilter,
  language,
  isDark,
  focusReportId,
  onSelectReport,
  mapProperties,
  handleRef,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapKitRef = useRef<MapKitMapInstance | null>(null);
  const mapKitAnnotationsRef = useRef<MapKitAnnotationInstance[]>([]);
  const vectorMapRef = useRef<MapLibreMap | null>(null);
  const vectorMarkersRef = useRef<MapLibreMarker[]>([]);
  const userMarkerRef = useRef<MapLibreMarker | null>(null);
  const currentStyleRef = useRef<string>(isDark ? APPLE_VECTOR_DARK : APPLE_VECTOR_LIGHT);
  const offlineFallbackRef = useRef<boolean>(false);
  const [useStaticFallback, setUseStaticFallback] = useState(false);

  const props = {
    mapType: mapProperties?.mapType ?? 'standard',
    showsCompass: mapProperties?.showsCompass ?? true,
    showsScale: mapProperties?.showsScale ?? true,
    showsUserLocation: mapProperties?.showsUserLocation ?? true,
    showsPointsOfInterest: mapProperties?.showsPointsOfInterest ?? true,
    showsTraffic: mapProperties?.showsTraffic ?? false,
    isZoomEnabled: mapProperties?.isZoomEnabled ?? true,
    isScrollEnabled: mapProperties?.isScrollEnabled ?? true,
    isRotationEnabled: mapProperties?.isRotationEnabled ?? true,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const mapKitToken = getRuntimeConfig().mapKitToken;
    const initialLat = reports[0]?.lat ?? (language === 'ro' ? 44.4362 : 37.7852);
    const initialLng = reports[0]?.lng ?? (language === 'ro' ? 26.0911 : -122.4081);

    const mountVectorAppleCanvas = (): (() => void) | undefined => {
      if (cancelled || !containerRef.current || vectorMapRef.current) return undefined;
      const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      const styleUrl = isDark ? APPLE_VECTOR_DARK : APPLE_VECTOR_LIGHT;
      currentStyleRef.current = styleUrl;
      offlineFallbackRef.current = isOfflineNow;

      let map: MapLibreMap;
      try {
        map = new MapLibreMap({
          container: containerRef.current,
          style: isOfflineNow ? buildOfflineAppleVectorStyle(isDark) : styleUrl,
          center: [initialLng, initialLat],
          zoom: 12.6,
          attributionControl: false,
          interactive: props.isScrollEnabled || props.isZoomEnabled,
          scrollZoom: props.isZoomEnabled,
          boxZoom: props.isZoomEnabled,
          dragPan: props.isScrollEnabled,
          dragRotate: props.isRotationEnabled,
          touchZoomRotate: props.isZoomEnabled,
          pitchWithRotate: props.isRotationEnabled,
        });
      } catch {
        setUseStaticFallback(true);
        return undefined;
      }

      map.addControl(
        new AttributionControl({
          compact: true,
          customAttribution: 'Apple Maps',
        }),
        'bottom-left'
      );

      if (props.showsCompass) {
        map.addControl(
          new NavigationControl({ showCompass: true, showZoom: false, visualizePitch: true }),
          'top-right'
        );
      }

      if (props.showsScale) {
        map.addControl(new ScaleControl({ maxWidth: 84, unit: 'metric' }), 'bottom-left');
      }

      let styleLoaded = isOfflineNow;
      const activateOfflineAppleCanvas = () => {
        if (cancelled || offlineFallbackRef.current) return;
        offlineFallbackRef.current = true;
        try {
          map.setStyle(buildOfflineAppleVectorStyle(isDark));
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
        if (!styleLoaded) {
          activateOfflineAppleCanvas();
        }
      });

      const offlineTimer = window.setTimeout(() => {
        if (!styleLoaded) {
          activateOfflineAppleCanvas();
        }
      }, 4200);

      vectorMapRef.current = map;

      if (handleRef) {
        handleRef.current = {
          flyToLocation: (lat, lng, zoom = 14.8) => {
            map.flyTo({ center: [lng, lat], zoom, duration: 680 });
          },
          setUserLocation: (lat, lng) => {
            userMarkerRef.current?.remove();
            const dotEl = document.createElement('div');
            dotEl.className = 'blob-user-pulse blob-ios-user-dot';
            userMarkerRef.current = new MapLibreMarker({ element: dotEl, anchor: 'center' })
              .setLngLat([lng, lat])
              .addTo(map);
          },
        };
      }

      const ro = new ResizeObserver(() => map.resize());
      ro.observe(containerRef.current);
      const timer = window.setTimeout(() => map.resize(), 120);

      return () => {
        window.clearTimeout(offlineTimer);
        window.clearTimeout(timer);
        ro.disconnect();
        vectorMarkersRef.current.forEach((m) => m.remove());
        vectorMarkersRef.current = [];
        userMarkerRef.current?.remove();
        userMarkerRef.current = null;
        map.remove();
        vectorMapRef.current = null;
      };
    };

    let cleanupVector: (() => void) | undefined;

    if (mapKitToken) {
      loadMapKitJS(mapKitToken, language).then((ready) => {
        if (cancelled) return;
        if (ready && window.mapkit && containerRef.current) {
          try {
            const mk = window.mapkit;
            const mapTypeMap = {
              standard: mk.Map.MapTypes.Standard,
              mutedStandard: mk.Map.MapTypes.MutedStandard,
              satellite: mk.Map.MapTypes.Satellite,
              hybrid: mk.Map.MapTypes.Hybrid,
            };

            const appleMap = new mk.Map(containerRef.current, {
              center: new mk.Coordinate(initialLat, initialLng),
              region: new mk.CoordinateRegion(
                new mk.Coordinate(initialLat, initialLng),
                new mk.CoordinateSpan(0.05, 0.05)
              ),
              mapType: mapTypeMap[props.mapType],
              colorScheme: isDark ? mk.Map.ColorSchemes.Dark : mk.Map.ColorSchemes.Light,
              showsCompass: props.showsCompass
                ? mk.FeatureVisibility.Adaptive
                : mk.FeatureVisibility.Hidden,
              showsScale: props.showsScale
                ? mk.FeatureVisibility.Adaptive
                : mk.FeatureVisibility.Hidden,
              showsUserLocation: props.showsUserLocation,
              showsUserLocationControl: false,
              showsMapTypeControl: false,
              showsPointsOfInterest: props.showsPointsOfInterest,
              showsTraffic: props.showsTraffic,
              isZoomEnabled: props.isZoomEnabled,
              isScrollEnabled: props.isScrollEnabled,
              isRotationEnabled: props.isRotationEnabled,
            });

            appleMap.addEventListener('error', () => {
              if (cancelled || vectorMapRef.current) return;
              try {
                appleMap.destroy();
              } catch {
                // ignore
              }
              if (mapKitRef.current === appleMap) {
                mapKitRef.current = null;
              }
              cleanupVector = mountVectorAppleCanvas();
            });

            appleMap.addEventListener('select', (e) => {
              const report = e.annotation?.data as Report | undefined;
              if (report) {
                onSelectReport(report);
                appleMap.setCenterAnimated(new mk.Coordinate(report.lat, report.lng), true);
              }
            });

            appleMap.addEventListener('deselect', () => {
              onSelectReport(null);
            });

            mapKitRef.current = appleMap;

            if (handleRef) {
              handleRef.current = {
                flyToLocation: (lat, lng, zoom = 14.8) => {
                  const spanDelta = Math.max(0.005, 360 / Math.pow(2, zoom));
                  appleMap.setRegionAnimated(
                    new mk.CoordinateRegion(
                      new mk.Coordinate(lat, lng),
                      new mk.CoordinateSpan(spanDelta, spanDelta)
                    ),
                    true
                  );
                },
                setUserLocation: () => {
                  appleMap.showsUserLocation = true;
                },
              };
            }
          } catch {
            cleanupVector = mountVectorAppleCanvas();
          }
        } else {
          cleanupVector = mountVectorAppleCanvas();
        }
      });
    } else {
      cleanupVector = mountVectorAppleCanvas();
    }

    return () => {
      cancelled = true;
      cleanupVector?.();
      if (mapKitRef.current) {
        try {
          mapKitRef.current.destroy();
        } catch {
          // ignore
        }
        mapKitRef.current = null;
      }
      mapKitAnnotationsRef.current = [];
    };
  }, []);

  // Sync light/dark colorScheme and Apple Map properties
  useEffect(() => {
    const mk = window.mapkit;
    if (mapKitRef.current && mk) {
      mapKitRef.current.colorScheme = isDark
        ? mk.Map.ColorSchemes.Dark
        : mk.Map.ColorSchemes.Light;
      mapKitRef.current.showsPointsOfInterest = props.showsPointsOfInterest;
      mapKitRef.current.showsTraffic = props.showsTraffic;
      mapKitRef.current.showsUserLocation = props.showsUserLocation;
      return;
    }

    const vectorMap = vectorMapRef.current;
    if (vectorMap) {
      if (offlineFallbackRef.current) {
        vectorMap.setStyle(buildOfflineAppleVectorStyle(isDark));
        return;
      }
      const targetStyle = isDark ? APPLE_VECTOR_DARK : APPLE_VECTOR_LIGHT;
      if (currentStyleRef.current !== targetStyle) {
        currentStyleRef.current = targetStyle;
        vectorMap.setStyle(targetStyle);
      }
    }
  }, [isDark, props.showsPointsOfInterest, props.showsTraffic, props.showsUserLocation]);

  // Render annotations / zone-halo numeric markers on Apple Map
  useEffect(() => {
    const mk = window.mapkit;
    const appleMap = mapKitRef.current;

    if (appleMap && mk) {
      if (mapKitAnnotationsRef.current.length > 0) {
        appleMap.removeAnnotations(mapKitAnnotationsRef.current);
        mapKitAnnotationsRef.current = [];
      }

      const nextAnnotations = reports.map((report) => {
        const pinColor = getReportPinColor(report);
        return new mk.MarkerAnnotation(new mk.Coordinate(report.lat, report.lng), {
          color: pinColor,
          glyphColor: '#FFFFFF',
          glyphText: String(report.score),
          title: report.title,
          subtitle: `${report.date} · ${Math.round(Math.max(1.0, Math.min(10.0, 10.5 - report.score * 0.65)) * 10)}/100`,
          data: report,
        });
      });

      if (nextAnnotations.length > 0) {
        appleMap.addAnnotations(nextAnnotations);
        mapKitAnnotationsRef.current = nextAnnotations;
        if (nextAnnotations.length > 1 && !focusReportId) {
          appleMap.showItems(nextAnnotations, { animate: false });
        }
      }
      return;
    }

    const vectorMap = vectorMapRef.current;
    if (!vectorMap) return;

    vectorMarkersRef.current.forEach((m) => m.remove());
    vectorMarkersRef.current = [];

    reports.forEach((report) => {
      const color = getReportPinColor(report);
      const halo = getReportHaloColors(report);
      const eco100 = Math.round(Math.max(1.0, Math.min(10.0, 10.5 - report.score * 0.65)) * 10);
      const nearbyCount = reports.filter(
        (other) =>
          Math.abs(other.lat - report.lat) < 0.015 &&
          Math.abs(other.lng - report.lng) < 0.015
      ).length;

      const wrap = document.createElement('div');
      wrap.className = 'blob-map-marker-wrap';

      const zone = document.createElement('span');
      zone.className = 'blob-map-zone';
      zone.style.backgroundColor = halo.fill;
      zone.style.borderColor = halo.border;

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
        vectorMap.easeTo({ center: [report.lng, report.lat], duration: 420 });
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
        .addTo(vectorMap);
      vectorMarkersRef.current.push(marker);
    });

    if (mapFilter === 'mine' && reports.length === 0) {
      const dotEl = document.createElement('div');
      dotEl.className = 'blob-user-pulse blob-ios-user-dot';
      const fallbackLngLat: [number, number] =
        language === 'ro' ? [26.0911, 44.4362] : [-122.4081, 37.7852];
      const dotMarker = new MapLibreMarker({ element: dotEl, anchor: 'center' })
        .setLngLat(fallbackLngLat)
        .addTo(vectorMap);
      vectorMarkersRef.current.push(dotMarker);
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
          vectorMap.fitBounds(bounds, { padding: 72, maxZoom: 13.8, duration: 0 });
        }
      } else {
        vectorMap.easeTo({
          center: [targetReports[0].lng, targetReports[0].lat],
          zoom: 13.4,
          duration: 320,
        });
      }
    }
  }, [reports, mapFilter, language, focusReportId, onSelectReport]);

  // Focus specific report when opened from Zones sheet
  useEffect(() => {
    if (!focusReportId) return;
    const match = allReports.find((r) => r.id === focusReportId);
    if (!match) return;

    onSelectReport(match);

    const mk = window.mapkit;
    if (mapKitRef.current && mk) {
      mapKitRef.current.setRegionAnimated(
        new mk.CoordinateRegion(
          new mk.Coordinate(match.lat, match.lng),
          new mk.CoordinateSpan(0.012, 0.012)
        ),
        true
      );
      return;
    }

    vectorMapRef.current?.flyTo({
      center: [match.lng, match.lat],
      zoom: 15.5,
      duration: 600,
    });
  }, [focusReportId, allReports, onSelectReport]);

  if (useStaticFallback) {
    return (
      <OfflineFallbackMap
        variant="apple"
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

  return (
    <div
      ref={containerRef}
      data-map-provider="apple-map"
      className="blob-apple-map h-full w-full"
    />
  );
}
