import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { Button, Sheet } from 'glisse';
import { copy, GREEN } from '../copy';
import type { Language, ThemeColors, WasteCategory } from '../types';
import { LeafFilledIcon, StarCircleIcon } from './BlobIcons';
import { useModalOverlay } from '../utils/modalOverlay';
import type { DetectionItem, ZoneScanEvaluation } from '../utils/zoneScoring';

type Props = {
  pendingCapture: {
    score: number;
    photoDataUrl?: string;
    detections?: DetectionItem[];
    zoneEvaluation?: ZoneScanEvaluation;
  } | null;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  onSave: (payload: {
    score: number;
    category: WasteCategory;
    title: string;
    photoDataUrl?: string;
    detections?: DetectionItem[];
  }) => void;
  onClose: () => void;
  saving?: boolean;
  uploadProgress?: number;
};

function inferCategoryFromCapture(score: number, detections?: DetectionItem[]): WasteCategory {
  if (!detections || detections.length === 0 || score <= 2) {
    return 'clean';
  }
  const labels = detections.map((d) => d.label.toLowerCase());
  if (labels.some((l) => l.includes('battery') || l.includes('broken glass') || l.includes('hazardous') || l.includes('chemical'))) {
    return 'mixed';
  }
  if (labels.some((l) => l.includes('food') || l.includes('organic'))) {
    return 'organic';
  }
  if (score <= 6) {
    return 'recyclable';
  }
  return 'mixed';
}

export function ResultSheetModal({
  pendingCapture,
  language,
  colors,
  isDark,
  onSave,
  onClose,
  saving = false,
  uploadProgress = 0,
}: Props) {
  useModalOverlay(Boolean(pendingCapture));

  const t = copy[language];
  const score = pendingCapture?.score ?? 1;
  const detections = pendingCapture?.detections ?? [];
  const category = inferCategoryFromCapture(score, detections);
  const zoneEval = pendingCapture?.zoneEvaluation;

  const categoryLabels: Record<WasteCategory, { ro: string; en: string }> = {
    clean: { ro: 'Zonă curată', en: 'Clean area' },
    recyclable: { ro: 'Reciclabil', en: 'Recyclable' },
    organic: { ro: 'Organic', en: 'Organic' },
    mixed: { ro: 'Deșeuri mixte', en: 'Mixed waste' },
  };
  const defaultTitle = language === 'ro' ? categoryLabels[category].ro : categoryLabels[category].en;
  const detectionCount = detections.length;
  const detectionSummary =
    detectionCount === 0
      ? (language === 'ro' ? 'Niciun deșeu detectat automat' : 'No waste detected automatically')
      : detectionCount === 1
        ? (language === 'ro' ? '1 deșeu detectat automat' : '1 waste item detected automatically')
        : (language === 'ro' ? `${detectionCount} deșeuri detectate automat` : `${detectionCount} waste items detected automatically`);

  const canSave = zoneEval ? zoneEval.canSave : true;
  const isBlocked = Boolean(zoneEval && !zoneEval.canSave);
  const isMotivation = Boolean(zoneEval?.isMotivationBonus);
  const earnedPts = zoneEval?.points ?? 0;

  return (
    <Sheet
      open={Boolean(pendingCapture)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      handle
      closeButton
      title={t.result}
    >
      {pendingCapture && (
        <div className="flex flex-col gap-[14px] pb-[8px]">
          <div className="flex items-center gap-[12px]">
            {pendingCapture.photoDataUrl && (
              <img
                src={pendingCapture.photoDataUrl}
                alt="Scanned preview"
                className="h-[58px] w-[58px] shrink-0 rounded-[14px] object-cover shadow-sm"
              />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-[6px]">
                <span
                  className="inline-flex items-center gap-[5px] rounded-full px-[10px] py-[4px] text-[12px] font-semibold"
                  style={{
                    backgroundColor:
                      score <= 4 ? 'rgba(40, 205, 65, 0.14)' : score <= 7 ? 'rgba(255, 159, 10, 0.16)' : 'rgba(255, 59, 48, 0.15)',
                    color: score <= 4 ? GREEN : score <= 7 ? '#FF9F0A' : '#FF3B30',
                  }}
                >
                  <LeafFilledIcon size={12} color={score <= 4 ? GREEN : score <= 7 ? '#FF9F0A' : '#FF3B30'} />
                  <span>{defaultTitle}</span>
                </span>
              </div>
              <p className="mt-[6px] text-[13px]" style={{ color: colors.secondary }}>
                {detectionSummary}
              </p>
            </div>
          </div>

          {/* Automatic Pollution Score Row */}
          <div
            className="flex min-h-[64px] items-center gap-[12px] rounded-[20px] p-[13px] shadow-[0_2px_10px_rgba(0,0,0,0.045)]"
            style={{
              backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
            }}
          >
            <div
              className="flex h-[40px] w-[40px] items-center justify-center rounded-[12px]"
              style={{
                backgroundColor:
                  score <= 4 ? 'rgba(40, 205, 65, 0.15)' : 'rgba(255, 159, 10, 0.16)',
              }}
            >
              {score <= 4 ? (
                <LeafFilledIcon size={20} color={GREEN} />
              ) : (
                <AlertTriangle size={20} color="#FF9F0A" />
              )}
            </div>
            <div className="flex-1">
              <div className="text-[14px] font-semibold" style={{ color: colors.text }}>
                {t.pollution}
              </div>
              <div className="text-[12.5px]" style={{ color: colors.secondary }}>
                {score}/10
              </div>
            </div>
            <span
              className="tabular-nums text-[24px] font-bold"
              style={{ color: score <= 4 ? GREEN : score <= 7 ? '#FF9F0A' : '#FF3B30' }}
            >
              {score}
            </span>
          </div>

          {/* Points Earned / Rate Limit / Already Reported / Starter Bonus */}
          {isBlocked && zoneEval ? (
            <div
              className="flex min-h-[64px] items-center gap-[12px] rounded-[20px] border p-[13px]"
              style={{
                backgroundColor: isDark ? 'rgba(255, 69, 58, 0.14)' : 'rgba(255, 59, 48, 0.08)',
                borderColor: 'rgba(255, 69, 58, 0.35)',
              }}
            >
              <div
                className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[12px]"
                style={{ backgroundColor: 'rgba(255, 69, 58, 0.18)' }}
              >
                {zoneEval.rateLimited ? (
                  <Clock size={20} color="#FF453A" />
                ) : (
                  <AlertTriangle size={20} color="#FF453A" />
                )}
              </div>
              <div className="flex-1">
                <div className="text-[14px] font-semibold" style={{ color: '#FF453A' }}>
                  {zoneEval.title}
                </div>
                <div className="text-[12.5px]" style={{ color: colors.secondary }}>
                  {zoneEval.description}
                </div>
              </div>
              <span className="tabular-nums text-[15px] font-bold" style={{ color: '#FF453A' }}>
                0 {t.pts}
              </span>
            </div>
          ) : isMotivation && zoneEval ? (
            <div
              className="flex min-h-[64px] items-center gap-[12px] rounded-[20px] border p-[13px]"
              style={{
                backgroundColor: isDark ? 'rgba(255, 159, 10, 0.14)' : 'rgba(255, 159, 10, 0.08)',
                borderColor: 'rgba(255, 159, 10, 0.35)',
              }}
            >
              <div
                className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[12px]"
                style={{ backgroundColor: 'rgba(255, 159, 10, 0.18)' }}
              >
                <Sparkles size={20} color="#FF9F0A" />
              </div>
              <div className="flex-1">
                <div className="text-[14px] font-semibold" style={{ color: '#FF9F0A' }}>
                  {zoneEval.title}
                </div>
                <div className="text-[12.5px]" style={{ color: colors.secondary }}>
                  {zoneEval.description}
                </div>
              </div>
              <span className="tabular-nums text-[15px] font-bold" style={{ color: '#FF9F0A' }}>
                +{earnedPts} {t.pts}
              </span>
            </div>
          ) : (
            <div
              className="flex min-h-[60px] items-center gap-[12px] rounded-[20px] p-[13px] shadow-[0_2px_10px_rgba(0,0,0,0.045)]"
              style={{
                backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
              }}
            >
              <div
                className="flex h-[40px] w-[40px] items-center justify-center rounded-[12px]"
                style={{ backgroundColor: 'rgba(40, 205, 65, 0.14)' }}
              >
                <StarCircleIcon size={22} bgColor={GREEN} />
              </div>
              <div className="flex-1">
                <div className="text-[14px] font-semibold" style={{ color: colors.text }}>
                  {t.earned}
                </div>
                {zoneEval && (
                  <div className="text-[12px]" style={{ color: colors.secondary }}>
                    {zoneEval.title}
                  </div>
                )}
              </div>
              <span
                className="tabular-nums text-[15px] font-bold"
                style={{ color: earnedPts > 0 ? GREEN : colors.secondary }}
              >
                {earnedPts > 0 ? `+${earnedPts}` : '0'} {t.points}
              </span>
            </div>
          )}

          <Button
            type="button"
            variant="filled"
            tint={canSave ? GREEN : '#8E8E93'}
            size="lg"
            disabled={!canSave || saving}
            icon={<CheckCircle2 size={18} />}
            className="mt-[2px] w-full !h-[50px] !text-[16px] font-semibold"
            onClick={() =>
              onSave({
                score,
                category,
                title: defaultTitle,
                photoDataUrl: pendingCapture.photoDataUrl,
                detections: pendingCapture.detections,
              })
            }
          >
            {saving
              ? `${language === 'ro' ? 'Se încarcă în CloudKit' : 'Uploading to CloudKit'} ${uploadProgress}%`
              : isBlocked && zoneEval
                ? zoneEval.title
                : t.save}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
