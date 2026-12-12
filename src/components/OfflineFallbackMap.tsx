import React, { useEffect, useMemo, useState } from 'react';
import type { Language, MapFilter, Report } from '../types';
import type { AppleMapHandle } from './AppleMapView';

type Props = {
  variant: 'apple' | 'standard';
  reports: Report[];
  allReports: Report[];
  mapFilter: MapFilter;
  language: Language;
  isDark: boolean;
  focusReportId?: string | null;
  onSelectReport: (report: Report | null) => void;
  handleRef?: React.MutableRefObject<AppleMapHandle | null>;
};

export function OfflineFallbackMap({
  variant,
  reports,
  allReports,
  mapFilter,
  language,
  isDark,
  focusReportId,
  onSelectReport,
  handleRef,
}: Props) {
  const defaultLat = language === 'ro' ? 44.4362 : 37.7852;
  const defaultLng = language === 'ro' ? 26.0911 : -122.4081;

  const [center, setCenter] = useState<{ lat: number; lng: number }>(() => ({
    lat: reports[0]?.lat ?? defaultLat,
    lng: reports[0]?.lng ?? defaultLng,
  }));
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!handleRef) return;
    handleRef.current = {
      flyToLocation: (lat, lng) => {
        setCenter({ lat, lng });
      },
      setUserLocation: (lat, lng) => {
        setUserPos({ lat, lng });
      },
    };
  }, [handleRef]);

  useEffect(() => {
    if (!focusReportId) return;
    const match = allReports.find((r) => r.id === focusReportId);
    if (match) {
      setCenter({ lat: match.lat, lng: match.lng });
      onSelectReport(match);
    }
  }, [focusReportId, allReports, onSelectReport]);

  const projectedMarkers = useMemo(() => {
    const spanLat = 0.08;
    const spanLng = 0.1;
    return reports.map((report) => {
      const dx = (report.lng - center.lng) / spanLng;
      const dy = (center.lat - report.lat) / spanLat;
      const leftPct = Math.min(90, Math.max(10, 50 + dx * 65));
      const topPct = Math.min(82, Math.max(16, 48 + dy * 65));
      return { report, leftPct, topPct };
    });
  }, [reports, center.lat, center.lng]);

  const landBg = isDark ? '#1B2432' : variant === 'apple' ? '#EFECE4' : '#ECEFE9';
  const roadColor = isDark ? '#2D3A4B' : '#FFFFFF';
  const roadStroke = isDark ? '#1E2836' : '#D8D4C9';
  const parkColor = isDark ? '#142E27' : '#CFE9CA';
  const waterColor = isDark ? '#0F1824' : '#A9D6F5';

  return (
    <div
      data-map-provider={variant === 'apple' ? 'apple-map-fallback' : 'standard-map-fallback'}
      className="relative h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: landBg }}
      onClick={() => onSelectReport(null)}
    >
      <svg
        viewBox="0 0 400 720"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <rect width="400" height="720" fill={landBg} />
        <ellipse cx="115" cy="190" rx="74" ry="52" fill={parkColor} opacity="0.9" />
        <rect x="240" y="420" width="110" height="84" rx="22" fill={parkColor} opacity="0.85" />
        <path
          d="M -20 340 Q 120 315 215 355 T 430 330"
          fill="none"
          stroke={waterColor}
          strokeWidth="22"
          strokeLinecap="round"
        />
        <g stroke={roadStroke} strokeWidth="11" strokeLinecap="round" fill="none">
          <path d="M -20 220 L 420 250" />
          <path d="M 190 -20 L 210 740" />
          <path d="M 40 580 L 360 120" />
          <path d="M -20 490 L 420 510" />
        </g>
        <g stroke={roadColor} strokeWidth="7" strokeLinecap="round" fill="none">
          <path d="M -20 220 L 420 250" />
          <path d="M 190 -20 L 210 740" />
          <path d="M 40 580 L 360 120" />
          <path d="M -20 490 L 420 510" />
        </g>
      </svg>

      {projectedMarkers.map(({ report, leftPct, topPct }) => {
        const eco10 = Math.max(1.0, Math.min(10.0, 10.5 - report.score * 0.65));
        const eco100 = Math.round(eco10 * 10);
        const isClean = report.status === 'cleaned' || eco10 >= 7.5;
        const pinColor = isClean ? '#30D158' : eco10 >= 6.0 ? '#FF9F0A' : '#FF453A';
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

        return (
          <div
            key={report.id}
            className="blob-map-marker-wrap"
            style={{
              position: 'absolute',
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <span
              className="blob-map-zone"
              style={{ backgroundColor: haloBg, borderColor: haloBorder }}
            />
            <div className="blob-map-pin-stack">
              <button
                type="button"
                className="blob-map-badge"
                style={{ backgroundColor: pinColor }}
                aria-label={`${report.title}, ${eco100}/100`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectReport(report);
                  setCenter({ lat: report.lat, lng: report.lng });
                }}
              >
                {eco100}
                {nearbyCount > 1 && (
                  <span className="blob-map-cluster-count">{nearbyCount}</span>
                )}
              </button>
              <span className="blob-map-stem" />
            </div>
          </div>
        );
      })}

      {(userPos || (mapFilter === 'mine' && reports.length === 0)) && (
        <div
          className={
            variant === 'apple'
              ? 'blob-user-pulse blob-ios-user-dot'
              : 'blob-user-pulse'
          }
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
          }}
        />
      )}
    </div>
  );
}
