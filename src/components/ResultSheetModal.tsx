import React from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  BatteryCharging,
  Box,
  Coffee,
  EyeOff,
  FileText,
  Flame,
  Info,
  Package,
  PlusCircle,
  Recycle,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wine,
} from 'lucide-react';
import { Button, Sheet } from 'glisse';
import { GREEN } from '../copy';
import type { Language, Report, ThemeColors } from '../types';
import { EcoHaptics } from '../utils/haptics';
import {
  getRecyclingAdviceForReport,
  type BinColorName,
  type RecyclingAdvice,
} from '../utils/wasteAnalyzer';
import { LeafFilledIcon } from './BlobIcons';

type ResultSheetProps = {
  report: Report | null;
  ecoScore: number;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  onClose: () => void;
};

type NoDetectionSheetProps = {
  message: string | null;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  onClose: () => void;
};

function pollutionColor(score: number): string {
  if (score <= 10) {
    if (score < 4) return '#30D158';
    if (score <= 7) return '#FF9F0A';
    return '#FF3B30';
  }
  if (score < 30) return '#30D158';
  if (score < 60) return '#FF9F0A';
  return '#FF3B30';
}

function pollutionLabel(score: number, language: Language): string {
  const en = language === 'en';
  if (score <= 10) {
    if (score < 4) return en ? 'Clean area' : 'Zonă curată';
    if (score <= 7) return en ? 'Moderate pollution' : 'Poluare moderată';
    return en ? 'High pollution' : 'Poluare ridicată';
  }
  if (score < 30) return en ? 'Clean area' : 'Zonă curată';
  if (score < 60) return en ? 'Moderate pollution' : 'Poluare moderată';
  return en ? 'High pollution' : 'Poluare ridicată';
}

function ecoScoreColor(score: number): string {
  if (score >= 8) return '#30D158';
  if (score >= 5) return '#FFCC00';
  return '#FF3B30';
}

function ecoScoreLabel(score: number, language: Language): string {
  const en = language === 'en';
  if (score >= 8) return en ? 'Excellent quality' : 'Calitate excelentă';
  if (score >= 5) return en ? 'Good quality' : 'Calitate bună';
  return en ? 'Poor quality' : 'Calitate slabă';
}

function binColorHex(binColorName: BinColorName, isDark: boolean): string {
  switch (binColorName) {
    case 'yellow':
      return '#FFCC00';
    case 'blue':
      return '#007AFF';
    case 'green':
      return '#34C759';
    case 'red':
      return '#FF3B30';
    case 'brown':
      return '#A2845E';
    case 'gray':
    default:
      return isDark ? '#98989D' : '#6C6C70';
  }
}

function AdviceIcon({ id, color }: { id: string; color: string }) {
  const lower = id.toLowerCase();
  if (lower.includes('battery')) return <BatteryCharging size={20} color={color} />;
  if (lower.includes('cigarette') || lower.includes('aerosol')) return <Flame size={20} color={color} />;
  if (lower.includes('broken glass')) return <AlertTriangle size={20} color={color} />;
  if (lower.includes('glass')) return <Wine size={20} color={color} />;
  if (lower.includes('carton') || lower.includes('pizza') || lower.includes('box'))
    return <Box size={20} color={color} />;
  if (lower.includes('paper') || lower.includes('tissues')) return <FileText size={20} color={color} />;
  if (lower.includes('cup') || lower.includes('mug')) return <Coffee size={20} color={color} />;
  if (lower.includes('bag')) return <ShoppingBag size={20} color={color} />;
  if (lower.includes('can') || lower.includes('foil') || lower.includes('metal'))
    return <Package size={20} color={color} />;
  if (lower.includes('garbage')) return <Trash2 size={20} color={color} />;
  return <Recycle size={20} color={color} />;
}

function RecyclingAdviceCard({
  advice,
  language,
  colors,
  isDark,
}: {
  advice: RecyclingAdvice;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
}) {
  const en = language === 'en';
  const color = binColorHex(advice.binColorName, isDark);

  return (
    <div
      className="flex flex-col gap-[12px] rounded-[20px] border p-[16px]"
      style={{
        backgroundColor: isDark ? '#242426' : '#FFFFFF',
        borderColor: colors.border,
        boxShadow: isDark ? '0 4px 16px rgba(0,0,0,0.28)' : '0 4px 14px rgba(0,0,0,0.05)',
      }}
    >
      <div className="flex items-center gap-[12px]">
        <div
          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: `${color}26` }}
        >
          <AdviceIcon id={advice.id} color={color} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-bold leading-snug" style={{ color: colors.text }}>
            {advice.wasteType}
          </div>
          <div className="text-[12px] font-semibold leading-snug" style={{ color }}>
            {advice.binCategory}
          </div>
        </div>

        {advice.isHazardous && (
          <span className="shrink-0 rounded-full bg-[#FF3B30] px-[8px] py-[3px] text-[10px] font-extrabold tracking-wide text-white">
            {en ? 'WARNING' : 'ATENȚIE'}
          </span>
        )}
      </div>

      <div className="h-[0.5px]" style={{ backgroundColor: colors.border }} />

      <div className="flex flex-col gap-[6px]">
        <div className="text-[12px] font-bold" style={{ color: colors.secondary }}>
          {en ? 'Disposal instructions:' : 'Instrucțiuni de colectare:'}
        </div>
        {advice.actionSteps.map((step, idx) => (
          <div key={idx} className="flex items-start gap-[8px] text-[12.5px] leading-snug">
            <span className="w-[16px] shrink-0 font-bold" style={{ color }}>
              {idx + 1}.
            </span>
            <span className="flex-1" style={{ color: colors.text }}>
              {step}
            </span>
          </div>
        ))}
      </div>

      <div
        className="flex items-start gap-[8px] rounded-[10px] p-[10px]"
        style={{ backgroundColor: 'rgba(40, 205, 65, 0.09)' }}
      >
        <div className="mt-[2px] shrink-0">
          <LeafFilledIcon size={13} color={GREEN} />
        </div>
        <p className="text-[11px] leading-relaxed italic" style={{ color: colors.secondary }}>
          {advice.ecologicalImpact}
        </p>
      </div>
    </div>
  );
}

export function ResultSheetModal({
  report,
  ecoScore,
  language,
  colors,
  isDark,
  onClose,
}: ResultSheetProps) {
  const en = language === 'en';
  const score = report?.score ?? 1;
  const pColor = pollutionColor(score);
  const pointsEarned = report?.pointsEarned ?? 10;
  const eColor = ecoScoreColor(ecoScore);

  const ringRadius = 20;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.max(0, Math.min(1, ecoScore / 10)));

  const recyclingAdvices = report
    ? getRecyclingAdviceForReport(report.detectionResult, report.detectedLabels, language)
    : [];

  const handleDone = () => {
    EcoHaptics.tap('light');
    onClose();
  };

  return (
    <Sheet
      open={Boolean(report)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      handle
      closeButton={false}
    >
      {report && (
        <div className="no-scrollbar flex max-h-[82dvh] flex-col gap-[18px] overflow-y-auto pt-[6px] pb-[12px]">
          {/* Pollution Badge */}
          <div className="flex flex-col items-center pt-[6px]">
            <div className="relative flex h-[96px] w-[96px] items-center justify-center">
              <div
                className="absolute inset-0 rounded-full blur-[12px]"
                style={{ backgroundColor: `${pColor}26` }}
              />
              <div
                className="relative flex h-[86px] w-[86px] items-center justify-center rounded-full"
                style={{
                  border: `3.5px solid ${pColor}`,
                  backgroundColor: isDark ? 'rgba(28,28,30,0.65)' : 'rgba(255,255,255,0.85)',
                }}
              >
                <span
                  className="tabular-nums text-[36px] leading-none font-bold"
                  style={{ color: pColor }}
                >
                  {score}
                </span>
              </div>
            </div>

            <h3 className="mt-[14px] text-[22px] font-bold tracking-tight" style={{ color: colors.text }}>
              {pollutionLabel(score, language)}
            </h3>

            <div className="mt-[6px] flex items-center gap-[6px]">
              {pointsEarned >= 25 ? (
                <Sparkles size={17} color="#FFCC00" />
              ) : pointsEarned <= 8 ? (
                <ArrowDownCircle size={17} color="#FF9F0A" />
              ) : (
                <PlusCircle size={17} color={GREEN} />
              )}
              <span className="tabular-nums text-[16px] font-bold" style={{ color: GREEN }}>
                +{pointsEarned} {en ? 'points' : 'puncte'}
              </span>
            </div>

            {report.frequencyDescription && (
              <p
                className="mt-[6px] max-w-[300px] text-center text-[12.5px] leading-snug"
                style={{ color: colors.secondary }}
              >
                {report.frequencyDescription}
              </p>
            )}
          </div>

          {/* Eco Score Card */}
          <div
            className="flex items-center gap-[12px] rounded-[16px] border px-[14px] py-[12px]"
            style={{
              backgroundColor: isDark ? `${eColor}1A` : `${eColor}14`,
              borderColor: `${eColor}33`,
            }}
          >
            <div className="relative flex h-[48px] w-[48px] shrink-0 items-center justify-center">
              <svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90" aria-hidden="true">
                <circle
                  cx="24"
                  cy="24"
                  r={ringRadius}
                  fill="none"
                  stroke={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'}
                  strokeWidth="4"
                />
                <circle
                  cx="24"
                  cy="24"
                  r={ringRadius}
                  fill="none"
                  stroke={eColor}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span
                className="tabular-nums absolute text-[12.5px] font-bold"
                style={{ color: eColor }}
              >
                {ecoScore.toFixed(1)}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold" style={{ color: colors.secondary }}>
                Eco Score
              </div>
              <div className="text-[14px] font-semibold leading-snug" style={{ color: eColor }}>
                {ecoScore.toFixed(1)} / 10 — {ecoScoreLabel(ecoScore, language)}
              </div>
            </div>
          </div>

          {/* Proper Recycling Guide */}
          <div className="flex flex-col gap-[12px]">
            <div className="flex items-center gap-[8px]">
              <Recycle size={17} color={GREEN} strokeWidth={2.4} />
              <span className="text-[16px] font-bold" style={{ color: colors.text }}>
                {en ? 'Proper Recycling Guide' : 'Ghid Reciclare Corectă'}
              </span>
            </div>

            {recyclingAdvices.map((advice) => (
              <RecyclingAdviceCard
                key={advice.wasteType}
                advice={advice}
                language={language}
                colors={colors}
                isDark={isDark}
              />
            ))}
          </div>

          <Button
            type="button"
            variant="filled"
            tint={GREEN}
            size="lg"
            className="mt-[4px] w-full !h-[50px] !rounded-full !text-[16px] font-semibold"
            onClick={handleDone}
          >
            {en ? 'Got It' : 'Am înțeles'}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

export function NoDetectionSheetModal({
  message,
  language,
  colors,
  isDark,
  onClose,
}: NoDetectionSheetProps) {
  const en = language === 'en';

  const handleDone = () => {
    EcoHaptics.tap('light');
    onClose();
  };

  return (
    <Sheet
      open={Boolean(message)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      handle
      closeButton={false}
    >
      {message && (
        <div className="flex flex-col items-center gap-[18px] pt-[10px] pb-[12px]">
          <div className="relative flex h-[96px] w-[96px] items-center justify-center">
            <div
              className="absolute inset-0 rounded-full blur-[12px]"
              style={{ backgroundColor: 'rgba(255, 159, 10, 0.18)' }}
            />
            <div
              className="relative flex h-[86px] w-[86px] items-center justify-center rounded-full"
              style={{
                border: '3.5px solid rgba(255, 159, 10, 0.45)',
                backgroundColor: isDark ? 'rgba(28,28,30,0.65)' : 'rgba(255,255,255,0.85)',
              }}
            >
              <EyeOff size={34} color="#FF9F0A" strokeWidth={2.1} />
            </div>
          </div>

          <div className="flex flex-col items-center gap-[6px] text-center">
            <h3 className="text-[22px] font-bold tracking-tight" style={{ color: colors.text }}>
              {en ? 'No Detection' : 'Nicio detecție'}
            </h3>

            <div className="flex items-center gap-[6px]" style={{ color: colors.secondary }}>
              <Info size={16} />
              <span className="text-[16px] font-bold">
                +0 {en ? 'points' : 'puncte'}
              </span>
            </div>

            <p className="max-w-[300px] text-[12.5px] leading-snug" style={{ color: colors.secondary }}>
              {en
                ? 'The AI model did not detect relevant items in this photo. Your map and points remain unchanged.'
                : 'Modelul AI nu a detectat elemente relevante în această imagine. Harta și punctele tale au rămas neschimbate.'}
            </p>
          </div>

          <div
            className="flex w-full items-center gap-[12px] rounded-[16px] border px-[14px] py-[12px]"
            style={{
              backgroundColor: isDark ? 'rgba(255, 159, 10, 0.10)' : 'rgba(255, 159, 10, 0.08)',
              borderColor: 'rgba(255, 159, 10, 0.28)',
            }}
          >
            <AlertTriangle size={18} color="#FF9F0A" className="shrink-0" />
            <div className="min-w-0 flex-1 text-left">
              <div className="text-[11.5px] font-semibold" style={{ color: colors.secondary }}>
                {en ? 'ML Result' : 'Rezultat ML'}
              </div>
              <div className="line-clamp-2 text-[14px] font-semibold" style={{ color: colors.text }}>
                {message}
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="filled"
            tint="#FF9F0A"
            size="lg"
            className="mt-[4px] w-full !h-[50px] !rounded-full !text-[16px] font-semibold"
            onClick={handleDone}
          >
            {en ? 'Got It' : 'Am înțeles'}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
