import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronRight, Clock } from 'lucide-react';
import { copy, GREEN } from '../copy';
import type { Language, Report, ThemeColors } from '../types';
import { EcoHaptics } from '../utils/haptics';
import { useScanRateLimiter } from '../utils/scanRateLimiter';
import {
  LeafFilledIcon,
  PinDiscIcon,
  StarCircleIcon,
  TrendBoxIcon,
  ViewfinderIcon,
} from './BlobIcons';

type Props = {
  name: string;
  username: string;
  language: Language;
  reports: Report[];
  communityReports: Report[];
  availablePoints: number;
  colors: ThemeColors;
  isDark: boolean;
  onOpenCamera: () => void;
  onCooldownAlert: (formattedRemaining: string) => void;
  onOpenZones: () => void;
  onOpenTrend: () => void;
  onShowPoints: () => void;
};

export function ScanView({
  name,
  username,
  language,
  reports,
  communityReports,
  availablePoints,
  colors,
  isDark,
  onOpenCamera,
  onCooldownAlert,
  onOpenZones,
  onOpenTrend,
  onShowPoints,
}: Props) {
  const t = copy[language];
  const { isLocked, formattedRemainingTime } = useScanRateLimiter();

  const nearbyPublicReports = useMemo(() => {
    const activeCommunity = communityReports.filter(
      (r) => r.status !== 'archived' && (language === 'ro' ? r.lng > 0 : r.lng < 0)
    );
    const activeMine = reports.filter((r) => r.status !== 'archived');
    return activeCommunity.length > 0 ? [...activeMine, ...activeCommunity] : activeMine;
  }, [reports, communityReports, language]);

  const rawScore = useMemo(() => {
    if (nearbyPublicReports.length === 0) return 10.0;
    const avg =
      nearbyPublicReports.reduce((acc, r) => acc + (10.5 - r.score * 0.65), 0) /
      nearbyPublicReports.length;
    return Math.max(1.0, Math.min(10.0, avg));
  }, [nearbyPublicReports]);

  const targetProgress = rawScore / 10;
  const [animatedProgress, setAnimatedProgress] = useState(0);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setAnimatedProgress(targetProgress);
    });
    return () => window.cancelAnimationFrame(id);
  }, [targetProgress]);

  const ecoScoreText = rawScore.toFixed(1);
  const ringColor =
    rawScore >= 7.5 ? '#30D158' : rawScore >= 4.5 ? '#FF9F0A' : '#FF453A';

  const qualityLabel =
    rawScore >= 8.0
      ? t.qualityExcellent
      : rawScore >= 6.0
        ? t.qualityGood
        : rawScore >= 4.0
          ? t.qualityModerate
          : t.qualityPoor;

  const radius = 84;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - animatedProgress);

  const now = new Date();
  const thisMonthCount = reports.filter((r) => {
    const d = new Date(r.timestamp);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;
  const monthlyDelta = `+${thisMonthCount}`;

  const nearbyCount = nearbyPublicReports.length;
  const isWarningScore = rawScore < 7.5;

  return (
    <div
      className="tab-enter blob-scroll-pad flex flex-col gap-[18px] px-[20px]"
      style={{ paddingTop: 'calc(14px + env(safe-area-inset-top, 0px))' }}
    >
      {/* Greeting Header */}
      <div className="flex items-start justify-between gap-[12px]">
        <div className="min-w-0 flex-1">
          <p
            className="text-[15px] leading-tight font-normal"
            style={{ color: colors.secondary }}
          >
            {t.hello}
          </p>
          <h1
            className="mt-[1px] truncate text-[32px] leading-[1.12] font-bold tracking-[-0.7px]"
            style={{ color: colors.text }}
          >
            {name || username || 'Blob'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            EcoHaptics.tap('light');
            onShowPoints();
          }}
          className="mt-[10px] flex h-[36px] shrink-0 items-center gap-[7px] rounded-full border px-[11px] transition-transform active:scale-95"
          style={{
            backgroundColor: isDark ? '#18181B' : '#E9E9EC',
            borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)',
          }}
        >
          <StarCircleIcon size={18} bgColor={GREEN} />
          <span
            className="tabular-nums whitespace-nowrap text-[14px] font-semibold"
            style={{ color: isDark ? '#30D158' : '#047835' }}
          >
            {availablePoints} {t.pts}
          </span>
          <ChevronRight size={14} strokeWidth={2.3} style={{ color: colors.secondary }} />
        </button>
      </div>

      {/* Main Eco Score Card */}
      <div
        className="flex flex-col items-center rounded-[26px] border px-[20px] pt-[24px] pb-[26px]"
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
          boxShadow: isDark
            ? '0 10px 30px rgba(0, 0, 0, 0.35)'
            : '0 6px 26px rgba(0, 0, 0, 0.05)',
        }}
      >
        <span
          className="text-[12px] font-semibold tracking-[1.4px] uppercase"
          style={{ color: colors.secondary }}
        >
          {t.eco}
        </span>

        {/* SVG Circular Progress Ring */}
        <div className="relative my-[16px] flex h-[196px] w-[196px] items-center justify-center">
          <svg
            width="196"
            height="196"
            viewBox="0 0 196 196"
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="98"
              cy="98"
              r={radius}
              fill="none"
              stroke={isDark ? '#2C2C2E' : '#E5E5EA'}
              strokeWidth={strokeWidth}
            />
            <circle
              cx="98"
              cy="98"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                transition:
                  'stroke-dashoffset 850ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease',
              }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span
              className="tabular-nums text-[46px] leading-none font-bold tracking-[-1.5px]"
              style={{ color: colors.text }}
            >
              {ecoScoreText}
            </span>
            <span
              className="mt-[4px] text-[14.5px] font-normal"
              style={{ color: colors.secondary }}
            >
              {t.outOf}
            </span>
          </div>
        </div>

        {/* Nearby Scans / Quality Capsule */}
        <div
          className="flex items-center gap-[7px] rounded-full border px-[14px] py-[6px]"
          style={{
            backgroundColor: isDark ? '#252528' : '#EAEAEF',
            borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)',
          }}
        >
          {nearbyCount > 0 && isWarningScore ? (
            <AlertTriangle size={15} color={ringColor} fill={ringColor} strokeWidth={1.8} />
          ) : (
            <LeafFilledIcon size={15} color={ringColor} />
          )}
          <span className="tabular-nums text-[14px] font-semibold" style={{ color: colors.text }}>
            {nearbyCount > 0
              ? `${nearbyCount} ${nearbyCount === 1 ? t.nearbyScan : t.nearbyScans}`
              : qualityLabel}
          </span>
        </div>

        <p
          className="mt-[14px] max-w-[280px] text-center text-[13.5px] leading-[1.4]"
          style={{ color: colors.secondary }}
        >
          {nearbyCount > 0 ? t.liveScoreHint : t.firstScanHint}
        </p>
      </div>

      {/* Primary Scan CTA (turns orange with remaining cooldown time when rate-limited) */}
      <button
        type="button"
        onClick={() => {
          if (isLocked) {
            EcoHaptics.notification('warning');
            onCooldownAlert(formattedRemainingTime);
          } else {
            EcoHaptics.tap('medium');
            onOpenCamera();
          }
        }}
        className="flex h-[56px] w-full items-center justify-center gap-[9px] rounded-full text-[16.5px] font-semibold text-white transition-transform active:scale-[0.97]"
        style={{
          background: isLocked
            ? 'linear-gradient(180deg, #FF9F0A 0%, #E08600 100%)'
            : 'linear-gradient(180deg, #2FD158 0%, #24BD42 100%)',
          boxShadow: isLocked
            ? '0 8px 22px rgba(255, 159, 10, 0.28)'
            : '0 8px 22px rgba(40, 205, 65, 0.28)',
        }}
      >
        {isLocked ? (
          <>
            <Clock size={20} color="#FFFFFF" strokeWidth={2.2} />
            <span>
              {language === 'en'
                ? `Cooldown active (${formattedRemainingTime})`
                : `Pauză obligatorie (${formattedRemainingTime})`}
            </span>
          </>
        ) : (
          <>
            <ViewfinderIcon size={20} color="#FFFFFF" strokeWidth={2.2} />
            <span>{t.scanArea}</span>
          </>
        )}
      </button>

      {/* Activity Section */}
      <div>
        <h2
          className="mb-[10px] text-[20px] font-bold tracking-[-0.3px]"
          style={{ color: colors.text }}
        >
          {t.activity}
        </h2>

        <div
          className="overflow-hidden rounded-[22px] border"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            boxShadow: isDark
              ? '0 6px 22px rgba(0, 0, 0, 0.28)'
              : '0 4px 20px rgba(0, 0, 0, 0.045)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              EcoHaptics.tap('light');
              onOpenZones();
            }}
            className="flex min-h-[60px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-white/[0.04]"
          >
            <div
              className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: isDark ? 'rgba(48, 209, 88, 0.15)' : '#E6F8EC',
              }}
            >
              <PinDiscIcon size={19} color={isDark ? '#30D158' : GREEN} />
            </div>
            <span className="flex-1 text-[15.5px] font-medium" style={{ color: colors.text }}>
              {t.zones}
            </span>
            <span
              className="tabular-nums mr-[2px] text-[15px]"
              style={{ color: colors.secondary }}
            >
              {reports.length}
            </span>
            <ChevronRight size={16} strokeWidth={2.2} style={{ color: isDark ? '#5A5A60' : '#C7C7CC' }} />
          </button>

          <div className="ml-[65px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

          <button
            type="button"
            onClick={() => {
              EcoHaptics.tap('light');
              onOpenTrend();
            }}
            className="flex min-h-[60px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-white/[0.04]"
          >
            <div
              className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: isDark ? 'rgba(48, 209, 88, 0.15)' : '#E6F8EC',
              }}
            >
              <TrendBoxIcon size={19} color={isDark ? '#30D158' : GREEN} />
            </div>
            <span className="flex-1 text-[15.5px] font-medium" style={{ color: colors.text }}>
              {t.trend}
            </span>
            <span
              className="tabular-nums mr-[2px] text-[15px] font-semibold"
              style={{ color: isDark ? '#30D158' : GREEN }}
            >
              {monthlyDelta}
            </span>
            <ChevronRight size={16} strokeWidth={2.2} style={{ color: isDark ? '#5A5A60' : '#C7C7CC' }} />
          </button>
        </div>
      </div>
    </div>
  );
}
