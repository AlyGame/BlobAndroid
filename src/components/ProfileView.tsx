import React, { useRef } from 'react';
import { Bell, Camera, ChevronRight, HelpCircle, Lock, LogOut, User } from 'lucide-react';
import { copy, GREEN, IOS_BLUE } from '../copy';
import type { Appearance, Language, Report, ThemeColors } from '../types';
import { ContrastHalfIcon, LeafFilledIcon, PinDiscIcon } from './BlobIcons';

type Props = {
  name: string;
  username: string;
  avatarDataUrl?: string;
  language: Language;
  reports: Report[];
  appearance: Appearance;
  colors: ThemeColors;
  isDark: boolean;
  onUpdateAvatar: (dataUrl: string) => void;
  onChooseAppearance: () => void;
  onOpenNotifications: () => void;
  onOpenPrivacy: () => void;
  onOpenHelp: () => void;
  onSignOut: () => void;
};

export function ProfileView({
  name,
  username,
  avatarDataUrl,
  language,
  reports,
  appearance,
  colors,
  isDark,
  onUpdateAvatar,
  onChooseAppearance,
  onOpenNotifications,
  onOpenPrivacy,
  onOpenHelp,
  onSignOut,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const t = copy[language];

  const appearanceValue =
    appearance === 'dark' ? t.dark : appearance === 'light' ? t.light : t.automatic;

  const ecoScore = reports.length
    ? Math.max(
        1.0,
        Math.min(
          10.0,
          reports.reduce((acc, r) => acc + (10.5 - r.score * 0.65), 0) / reports.length
        )
      ).toFixed(1)
    : '10.0';

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          onUpdateAvatar(canvas.toDataURL('image/jpeg', 0.8));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="tab-enter blob-scroll-pad flex flex-col gap-[20px] px-[20px]"
      style={{ paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))' }}
    >
      <h1
        className="text-[34px] leading-[1.15] font-bold tracking-[-0.8px]"
        style={{ color: colors.text }}
      >
        {t.profileTab}
      </h1>

      {/* Centered Avatar & Identity (Exact match to iOS Screenshot 2) */}
      <div className="flex flex-col items-center pt-[2px]">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="relative flex h-[92px] w-[92px] items-center justify-center rounded-full transition-transform active:scale-95"
          style={{
            backgroundColor: isDark ? '#2C2C2E' : '#EAEAEF',
            border: isDark
              ? '1.5px solid rgba(255,255,255,0.12)'
              : '1.5px solid rgba(0,0,0,0.08)',
          }}
          aria-label={avatarDataUrl ? t.changePhoto : t.addPhoto}
        >
          {avatarDataUrl ? (
            <img
              src={avatarDataUrl}
              alt={name || username}
              className="h-full w-full rounded-full object-cover"
            />
          ) : (
            <User size={44} color="#9E9EA4" fill="#9E9EA4" />
          )}

          <span
            className="absolute -right-[2px] -bottom-[2px] flex h-[28px] w-[28px] items-center justify-center rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.15)]"
            style={{
              backgroundColor: isDark ? '#3A3A3C' : '#FFFFFF',
            }}
          >
            <Camera size={14} color={isDark ? '#FFFFFF' : '#1C1C1E'} fill={isDark ? '#FFFFFF' : '#1C1C1E'} />
          </span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleAvatarSelect}
        />

        <div
          className="mt-[12px] text-[22px] leading-tight font-bold tracking-[-0.3px]"
          style={{ color: colors.text }}
        >
          {name || username || 'Blob'}
        </div>

        <div className="mt-[2px] text-[14.5px]" style={{ color: colors.secondary }}>
          @{username || 'user'}
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-[2px] flex min-h-[44px] items-center justify-center rounded-full px-[14px] text-[14px] font-medium transition-opacity active:opacity-65"
          style={{ color: IOS_BLUE }}
        >
          {avatarDataUrl ? t.changePhoto : t.addPhoto}
        </button>
      </div>

      {/* 2 Equal Stat Cards (Exact match to iOS Screenshot 2) */}
      <div className="grid grid-cols-2 gap-[14px]">
        <div
          className="flex min-h-[126px] flex-col items-center justify-center rounded-[22px] px-[12px] py-[16px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
          style={{ backgroundColor: colors.surface }}
        >
          <div
            className="mb-[10px] flex h-[38px] w-[38px] items-center justify-center rounded-full"
            style={{
              backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
            }}
          >
            <PinDiscIcon size={19} color={GREEN} />
          </div>
          <span
            className="tabular-nums text-[26px] leading-none font-bold"
            style={{ color: colors.text }}
          >
            {reports.length}
          </span>
          <span className="mt-[6px] text-[13px]" style={{ color: colors.secondary }}>
            {t.zones}
          </span>
        </div>

        <div
          className="flex min-h-[126px] flex-col items-center justify-center rounded-[22px] px-[12px] py-[16px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
          style={{ backgroundColor: colors.surface }}
        >
          <div
            className="mb-[10px] flex h-[38px] w-[38px] items-center justify-center rounded-full"
            style={{
              backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
            }}
          >
            <LeafFilledIcon size={18} color={GREEN} />
          </div>
          <span
            className="tabular-nums text-[26px] leading-none font-bold"
            style={{ color: colors.text }}
          >
            {ecoScore}
          </span>
          <span className="mt-[6px] text-[13px]" style={{ color: colors.secondary }}>
            {t.ecoScoreLabel}
          </span>
        </div>
      </div>

      {/* Grouped Settings Card (Exact 4 rows matching iOS Screenshot 2) */}
      <div
        className="overflow-hidden rounded-[22px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
        style={{ backgroundColor: colors.surface }}
      >
        <SettingRow
          icon={<ContrastHalfIcon size={18} color={GREEN} />}
          label={t.appearance}
          value={appearanceValue}
          colors={colors}
          isDark={isDark}
          onClick={onChooseAppearance}
        />

        <div className="ml-[64px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

        <SettingRow
          icon={<Bell size={18} color={GREEN} fill={GREEN} />}
          label={t.notifications}
          colors={colors}
          isDark={isDark}
          onClick={onOpenNotifications}
        />

        <div className="ml-[64px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

        <SettingRow
          icon={<Lock size={18} color={GREEN} fill={GREEN} />}
          label={t.privacyTab}
          colors={colors}
          isDark={isDark}
          onClick={onOpenPrivacy}
        />

        <div className="ml-[64px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

        <SettingRow
          icon={<HelpCircle size={18} color={GREEN} />}
          label={t.help}
          colors={colors}
          isDark={isDark}
          onClick={onOpenHelp}
        />
      </div>

      {/* Sign Out Button (Exact match to iOS Screenshot 2) */}
      <button
        type="button"
        onClick={onSignOut}
        className="flex h-[52px] w-full items-center justify-center gap-[8px] rounded-[16px] border text-[16px] font-semibold transition-transform active:scale-[0.98]"
        style={{
          backgroundColor: isDark ? 'rgba(255, 59, 48, 0.14)' : 'rgba(255, 59, 48, 0.08)',
          borderColor: 'rgba(255, 59, 48, 0.22)',
          color: '#FF3B30',
        }}
      >
        <LogOut size={18} color="#FF3B30" strokeWidth={2.1} />
        <span>{t.signOut}</span>
      </button>
    </div>
  );
}

function SettingRow({
  icon,
  label,
  value,
  colors,
  isDark,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value?: string;
  colors: ThemeColors;
  isDark: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[60px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-black/[0.03]"
    >
      <div
        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]"
        style={{
          backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
        }}
      >
        {icon}
      </div>
      <span className="flex-1 text-[15.5px] font-medium" style={{ color: colors.text }}>
        {label}
      </span>
      {value ? (
        <span className="mr-[2px] text-[14.5px]" style={{ color: colors.secondary }}>
          {value}
        </span>
      ) : null}
      <ChevronRight size={16} strokeWidth={2.2} style={{ color: '#C7C7CC' }} />
    </button>
  );
}
