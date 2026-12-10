import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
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

  if (!pendingCapture) return null;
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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="sheet-enter flex w-full max-w-[460px] flex-col gap-[14px] rounded-t-[28px] px-[22px] pt-[12px] pb-[32px] shadow-2xl"
        style={{
          backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
          color: colors.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-[2px] h-[5px] w-[40px] rounded-full bg-[#999999]/50" />

        <div className="flex items-center gap-[12px]">
          {pendingCapture.photoDataUrl && (
            <img
              src={pendingCapture.photoDataUrl}
              alt="Scanned preview"
              className="h-[54px] w-[54px] shrink-0 rounded-[14px] object-cover shadow-sm"
            />
          )}
          <div className="flex-1">
            <h2 className="text-[22px] font-bold tracking-[-0.4px]" style={{ color: colors.text }}>
              {t.result}
            </h2>
            <p className="text-[13px]" style={{ color: colors.secondary }}>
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
                      ? 'rgba(255,255,255,0.05)'
                      : '#F4F4F6',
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

        {/* Optional Area Name */}
        <input
          type="text"
          value={zoneName}
          onChange={(e) => setZoneName(e.target.value)}
          placeholder={
            language === 'ro' ? 'Nume zonă (opțional, ex: Parcul Central)' : 'Area name (optional)'
          }
          maxLength={40}
          className="h-[46px] w-full rounded-[14px] px-[14px] text-[15px] outline-none"
          style={{
            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
            color: colors.text,
          }}
        />

        {/* Pollution Score Row */}
        <div
          className="flex min-h-[64px] items-center gap-[12px] rounded-[18px] p-[13px]"
          style={{
            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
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
          className="flex min-h-[60px] items-center gap-[12px] rounded-[18px] p-[13px]"
          style={{
            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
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

        <button
          type="button"
          onClick={() =>
            onSave({
              score,
              category,
              title: zoneName.trim() || defaultTitle,
              photoDataUrl: pendingCapture.photoDataUrl,
            })
          }
          className="flex h-[54px] w-full items-center justify-center gap-[8px] rounded-full text-[17px] font-semibold text-white shadow-[0_8px_20px_rgba(40,205,65,0.28)] transition-transform active:scale-[0.98]"
          style={{
            background: 'linear-gradient(180deg, #2FD147 0%, #22BD3B 100%)',
          }}
        >
          <CheckCircle2 size={20} />
          <span>{t.save}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="py-[8px] text-center text-[15px] font-medium transition-opacity active:opacity-70"
          style={{ color: colors.secondary }}
        >
          {t.close}
        </button>
      </div>
    </div>
  );
}
