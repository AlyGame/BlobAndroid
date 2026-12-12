import React, { useEffect, useMemo, useState } from 'react';
import { GREEN } from '../copy';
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

  const landBg = isDark ? '#1A1D1B' : variant === 'apple' ? '#EFECE4' : '#ECEFE9';
  const roadColor = isDark ? '#2E3330' : '#FFFFFF';
  const roadStroke = isDark ? '#232624' : '#D8D4C9';
  const parkColor = isDark ? '#1F3326' : '#CFE9CA';
  const waterColor = isDark ? '#182C3C' : '#A9D6F5';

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
        const isClean = report.status === 'cleaned' || report.score <= 4;
        const pinColor = isClean ? GREEN : report.score <= 7 ? '#FF9F0A' : '#FF3B30';
        const haloBg = isClean
          ? 'rgba(40, 205, 65, 0.18)'
          : report.score <= 7
            ? 'rgba(255, 159, 10, 0.2)'
            : 'rgba(255, 59, 48, 0.2)';
        const haloBorder = isClean
          ? 'rgba(40, 205, 65, 0.42)'
          : report.score <= 7
            ? 'rgba(255, 159, 10, 0.45)'
            : 'rgba(255, 59, 48, 0.45)';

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
            <button
              type="button"
              className="blob-map-badge"
              style={{ backgroundColor: pinColor }}
              aria-label={`${report.title}, ${report.score}/10`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectReport(report);
                setCenter({ lat: report.lat, lng: report.lng });
              }}
            >
              {report.score}
            </button>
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
