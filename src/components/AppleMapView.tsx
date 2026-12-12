import React, { useEffect, useRef } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
} from 'maplibre-gl';
import type { Language, MapFilter, Report } from '../types';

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
  if (!token) return Promise.resolve(false);
  if (window.mapkit) {
    if (!mapKitInitialized) {
      window.mapkit.init({
        authorizationCallback: (done) => done(token),
        language: language === 'ro' ? 'ro-RO' : 'en-US',
      });
      mapKitInitialized = true;
    }
    return Promise.resolve(true);
  }
  if (mapKitScriptPromise) return mapKitScriptPromise;

  mapKitScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js';
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => {
      if (!window.mapkit) {
        resolve(false);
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
        resolve(true);
      } catch {
        resolve(false);
      }
    };
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return mapKitScriptPromise;
}

function getReportPinColor(report: Report): string {
  if (report.status === 'cleaned') return '#28CD41';
  if (report.score <= 4) return '#28CD41';
  if (report.score <= 7) return '#FF9F0A';
  return '#FF3B30';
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
    const mapKitToken = (import.meta.env.VITE_MAPKIT_TOKEN as string | undefined)?.trim() || '';
    const initialLat = reports[0]?.lat ?? (language === 'ro' ? 44.4362 : 37.7852);
    const initialLng = reports[0]?.lng ?? (language === 'ro' ? 26.0911 : -122.4081);

    const mountVectorAppleCanvas = () => {
      if (cancelled || !containerRef.current || vectorMapRef.current) return;
      const styleUrl = isDark ? APPLE_VECTOR_DARK : APPLE_VECTOR_LIGHT;
      currentStyleRef.current = styleUrl;

      const map = new MapLibreMap({
        container: containerRef.current,
        style: styleUrl,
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

      map.addControl(
        new AttributionControl({
          compact: true,
          customAttribution: 'Apple Maps',
        }),
        'bottom-left'
      );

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
        mapKitRef.current.destroy();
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
      const targetStyle = isDark ? APPLE_VECTOR_DARK : APPLE_VECTOR_LIGHT;
      if (currentStyleRef.current !== targetStyle) {
        currentStyleRef.current = targetStyle;
        vectorMap.setStyle(targetStyle);
      }
    }
  }, [isDark, props.showsPointsOfInterest, props.showsTraffic, props.showsUserLocation]);

  // Render annotations / markers on Apple Map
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
          title: report.title,
          subtitle: `${report.date} · ${(10.5 - report.score * 0.65).toFixed(1)}/10`,
          data: report,
        });
      });

      if (nextAnnotations.length > 0) {
        appleMap.addAnnotations(nextAnnotations);
        mapKitAnnotationsRef.current = nextAnnotations;
        if (mapFilter === 'mine' && nextAnnotations.length > 1 && !focusReportId) {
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
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'blob-map-dot cursor-pointer';
      el.style.background = color;
      el.setAttribute('aria-label', report.title);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectReport(report);
        vectorMap.easeTo({ center: [report.lng, report.lat], duration: 420 });
      });

      const marker = new MapLibreMarker({ element: el, anchor: 'center' })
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
    } else if (mapFilter === 'mine' && reports.length > 1 && !focusReportId) {
      const bounds = new LngLatBounds();
      reports.forEach((r) => bounds.extend([r.lng, r.lat]));
      const spanLat = bounds.getNorth() - bounds.getSouth();
      const spanLng = bounds.getEast() - bounds.getWest();
      if (spanLat < 1 && spanLng < 1) {
        vectorMap.fitBounds(bounds, { padding: 70, maxZoom: 13.8, duration: 0 });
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

  return (
    <div
      ref={containerRef}
      data-map-provider="apple-map"
      className="blob-apple-map h-full w-full"
    />
  );
}
