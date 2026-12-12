import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { copy, GREEN } from '../copy';
import type { Language, Report, ThemeColors } from '../types';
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
  availablePoints: number;
  colors: ThemeColors;
  isDark: boolean;
  onOpenCamera: () => void;
  onOpenZones: () => void;
  onOpenTrend: () => void;
  onShowPoints: () => void;
};

export function ScanView({
  name,
  username,
  language,
  reports,
  availablePoints,
  colors,
  isDark,
  onOpenCamera,
  onOpenZones,
  onOpenTrend,
  onShowPoints,
}: Props) {
  const t = copy[language];

  // Calculate dynamic eco score: 10.0 when no reports, or average impact from user scans
  const rawScore = reports.length
    ? Math.max(
        1.0,
        Math.min(
          10.0,
          reports.reduce((acc, r) => acc + (10.5 - r.score * 0.65), 0) / reports.length
        )
      )
    : 10.0;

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
    rawScore >= 7.5 ? '#28CD41' : rawScore >= 4.5 ? '#FF9F0A' : '#FF3B30';

  const qualityLabel =
    rawScore >= 8.0
      ? t.qualityExcellent
      : rawScore >= 6.0
        ? t.qualityGood
        : rawScore >= 4.0
          ? t.qualityModerate
          : t.qualityPoor;

  const radius = 82;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - animatedProgress);

  const monthlyDelta = reports.length ? `+${reports.length}` : '+0';

  return (
    <div
      className="tab-enter blob-scroll-pad flex flex-col gap-[20px] px-[20px]"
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
          onClick={onShowPoints}
          className="mt-[10px] flex h-[38px] shrink-0 items-center gap-[6px] rounded-full px-[11px] transition-transform active:scale-95"
          style={{
            backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#E9E9EC',
          }}
        >
          <StarCircleIcon size={20} bgColor={GREEN} />
          <span
            className="tabular-nums whitespace-nowrap text-[14px] font-semibold"
            style={{ color: isDark ? '#34D95B' : '#047835' }}
          >
            {availablePoints} {t.points}
          </span>
          <ChevronRight size={14} strokeWidth={2.3} style={{ color: colors.secondary }} />
        </button>
      </div>

      {/* Main Eco Score Card */}
      <div
        className="flex flex-col items-center rounded-[26px] px-[20px] pt-[24px] pb-[26px] shadow-[0_6px_26px_rgba(0,0,0,0.05)]"
        style={{
          backgroundColor: colors.surface,
        }}
      >
        <span
          className="text-[12.5px] font-semibold tracking-[1.2px] uppercase"
          style={{ color: colors.secondary }}
        >
          {t.eco}
        </span>

        {/* SVG Circular Progress Ring */}
        <div className="relative my-[16px] flex h-[190px] w-[190px] items-center justify-center">
          <svg
            width="190"
            height="190"
            viewBox="0 0 190 190"
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="95"
              cy="95"
              r={radius}
              fill="none"
              stroke={isDark ? 'rgba(255,255,255,0.1)' : '#E5E5EA'}
              strokeWidth={strokeWidth}
            />
            <circle
              cx="95"
              cy="95"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 850ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease',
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
              className="mt-[4px] text-[15px] font-normal"
              style={{ color: colors.secondary }}
            >
              {t.outOf}
            </span>
          </div>
        </div>

        {/* Quality Capsule Badge */}
        <div
          className="flex items-center gap-[7px] rounded-full px-[15px] py-[7px]"
          style={{
            backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#EAEAEF',
          }}
        >
          <LeafFilledIcon size={16} color={ringColor} />
          <span className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
            {qualityLabel}
          </span>
        </div>

        <p
          className="mt-[14px] max-w-[270px] text-center text-[14.5px] leading-[1.38]"
          style={{ color: colors.secondary }}
        >
          {reports.length ? t.nearbyHint : t.firstScanHint}
        </p>
      </div>

      {/* Primary Green Scan CTA */}
      <button
        type="button"
        onClick={onOpenCamera}
        className="flex h-[56px] w-full items-center justify-center gap-[9px] rounded-full text-[17px] font-semibold text-white shadow-[0_8px_22px_rgba(40,205,65,0.3)] transition-transform active:scale-[0.97]"
        style={{
          background: 'linear-gradient(180deg, #2FD147 0%, #22BD3B 100%)',
        }}
      >
        <ViewfinderIcon size={20} color="#FFFFFF" strokeWidth={2.2} />
        <span>{t.scanArea}</span>
      </button>

      {/* Activitate Section */}
      <div>
        <h2
          className="mb-[10px] text-[20px] font-bold tracking-[-0.3px]"
          style={{ color: colors.text }}
        >
          {t.activity}
        </h2>

        <div
          className="overflow-hidden rounded-[22px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
          style={{
            backgroundColor: colors.surface,
          }}
        >
          <button
            type="button"
            onClick={onOpenZones}
            className="flex min-h-[60px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-black/[0.03]"
          >
            <div
              className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
              }}
            >
              <PinDiscIcon size={19} color={GREEN} />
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
            <ChevronRight size={16} strokeWidth={2.2} style={{ color: '#C7C7CC' }} />
          </button>

          <div className="ml-[65px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

          <button
            type="button"
            onClick={onOpenTrend}
            className="flex min-h-[60px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-black/[0.03]"
          >
            <div
              className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
              }}
            >
              <TrendBoxIcon size={19} color={GREEN} />
            </div>
            <span className="flex-1 text-[15.5px] font-medium" style={{ color: colors.text }}>
              {t.trend}
            </span>
            <span
              className="tabular-nums mr-[2px] text-[15px] font-semibold"
              style={{ color: GREEN }}
            >
              {monthlyDelta}
            </span>
            <ChevronRight size={16} strokeWidth={2.2} style={{ color: '#C7C7CC' }} />
          </button>
        </div>
      </div>

      {/* Recent Scans list appears when user has scans */}
      {reports.length > 0 && (
        <div>
          <h3
            className="mb-[10px] text-[17px] font-bold tracking-[-0.2px]"
            style={{ color: colors.text }}
          >
            {t.recent}
          </h3>
          <div className="flex flex-col gap-[10px]">
            {reports.slice(0, 3).map((r) => {
              const isClean = r.score <= 4 || r.status === 'cleaned';
              const badgeColor = isClean ? GREEN : r.score <= 7 ? '#FF9F0A' : '#FF3B30';
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={onOpenZones}
                  className="flex min-h-[64px] w-full items-center gap-[12px] rounded-[18px] px-[14px] py-[10px] text-left shadow-[0_3px_14px_rgba(0,0,0,0.04)] transition-transform active:scale-[0.99]"
                  style={{ backgroundColor: colors.surface }}
                >
                  {r.photoDataUrl ? (
                    <img
                      src={r.photoDataUrl}
                      alt={r.title}
                      className="h-[42px] w-[42px] shrink-0 rounded-[12px] object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[12px]"
                      style={{ backgroundColor: `${badgeColor}18` }}
                    >
                      <LeafFilledIcon size={19} color={badgeColor} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-[14.5px] font-semibold"
                      style={{ color: colors.text }}
                    >
                      {r.title}
                    </div>
                    <div
                      className="truncate text-[12.5px]"
                      style={{ color: colors.secondary }}
                    >
                      {r.date} · {r.place}
                    </div>
                  </div>
                  <div
                    className="tabular-nums flex h-[32px] min-w-[32px] items-center justify-center rounded-full px-2 text-[13.5px] font-bold"
                    style={{
                      backgroundColor: `${badgeColor}18`,
                      color: badgeColor,
                    }}
                  >
                    {r.score}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
