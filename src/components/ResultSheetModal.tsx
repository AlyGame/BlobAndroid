import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button, Input, Sheet } from 'glisse';
import { copy, GREEN } from '../copy';
import type { Language, ThemeColors, WasteCategory } from '../types';
import { LeafFilledIcon, StarCircleIcon } from './BlobIcons';

type Props = {
  pendingCapture: { score: number; photoDataUrl?: string } | null;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  onSave: (payload: {
    score: number;
    category: WasteCategory;
    title: string;
    photoDataUrl?: string;
  }) => void;
  onClose: () => void;
};

export function ResultSheetModal({
  pendingCapture,
  language,
  colors,
  isDark,
  onSave,
  onClose,
}: Props) {
  const [score, setScore] = useState(3);
  const [category, setCategory] = useState<WasteCategory>('clean');
  const [zoneName, setZoneName] = useState('');

  useEffect(() => {
    if (pendingCapture) {
      setScore(pendingCapture.score);
      setCategory(
        pendingCapture.score <= 3
          ? 'clean'
          : pendingCapture.score <= 6
            ? 'recyclable'
            : 'mixed'
      );
      setZoneName('');
    }
  }, [pendingCapture]);

  const t = copy[language];

  const categories: Array<{ id: WasteCategory; labelRo: string; labelEn: string; defaultScore: number }> = [
    { id: 'clean', labelRo: 'Zonă curată', labelEn: 'Clean area', defaultScore: 1 },
    { id: 'recyclable', labelRo: 'Reciclabil', labelEn: 'Recyclable', defaultScore: 4 },
    { id: 'organic', labelRo: 'Organic', labelEn: 'Organic', defaultScore: 6 },
    { id: 'mixed', labelRo: 'Deșeuri mixte', labelEn: 'Mixed waste', defaultScore: 8 },
  ];

  const currentCat = categories.find((c) => c.id === category) || categories[0];
  const defaultTitle = language === 'ro' ? currentCat.labelRo : currentCat.labelEn;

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
                className="h-[54px] w-[54px] shrink-0 rounded-[14px] object-cover shadow-sm"
              />
            )}
            <div className="flex-1">
              <p className="text-[13.5px]" style={{ color: colors.secondary }}>
                {language === 'ro'
                  ? 'Selectează tipul zonei pentru raport'
                  : 'Select area condition for the report'}
              </p>
            </div>
          </div>

          {/* Waste Category Selector */}
          <div className="grid grid-cols-2 gap-[8px]">
            {categories.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setScore(cat.defaultScore);
                  }}
                  className="flex h-[42px] items-center justify-center gap-[6px] rounded-[14px] border text-[13.5px] font-semibold transition-all active:scale-95"
                  style={{
                    backgroundColor: active
                      ? 'rgba(40, 205, 65, 0.14)'
                      : isDark
                        ? 'rgba(255,255,255,0.06)'
                        : 'rgba(120, 120, 128, 0.08)',
                    borderColor: active ? GREEN : 'transparent',
                    color: active ? GREEN : colors.text,
                  }}
                >
                  <LeafFilledIcon size={14} color={active ? GREEN : colors.secondary} />
                  <span>{language === 'ro' ? cat.labelRo : cat.labelEn}</span>
                </button>
              );
            })}
          </div>

          {/* Optional Area Name using Glisse Input */}
          <Input
            size="lg"
            value={zoneName}
            onValueChange={setZoneName}
            placeholder={
              language === 'ro' ? 'Nume zonă (opțional, ex: Parcul Central)' : 'Area name (optional)'
            }
            maxLength={40}
            style={{ maxWidth: '100%' }}
          />

          {/* Pollution Score Row */}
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

          {/* Points Earned Row */}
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
            <div className="flex-1 text-[14px] font-semibold" style={{ color: colors.text }}>
              {t.earned}
            </div>
            <span className="tabular-nums text-[15px] font-bold" style={{ color: GREEN }}>
              +10 {t.points}
            </span>
          </div>

          <Button
            type="button"
            variant="filled"
            tint={GREEN}
            size="lg"
            icon={<CheckCircle2 size={18} />}
            className="mt-[2px] w-full !h-[50px] !text-[16px] font-semibold"
            onClick={() =>
              onSave({
                score,
                category,
                title: zoneName.trim() || defaultTitle,
                photoDataUrl: pendingCapture.photoDataUrl,
              })
            }
          >
            {t.save}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
