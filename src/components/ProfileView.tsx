import React, { useRef } from 'react';
import {
  Bell,
  CalendarCheck,
  Camera,
  ChevronRight,
  HelpCircle,
  Lock,
  LogOut,
  ShieldCheck,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import { copy, GREEN } from '../copy';
import type { Appearance, Language, Report, ThemeColors } from '../types';
import { ContrastHalfIcon, LeafFilledIcon, PinDiscIcon } from './BlobIcons';

type Props = {
  name: string;
  username: string;
  avatarDataUrl?: string;
  language: Language;
  reports: Report[];
  availablePoints: number;
  appearance: Appearance;
  colors: ThemeColors;
  isDark: boolean;
  onUpdateAvatar: (dataUrl: string) => void;
  onChooseAppearance: () => void;
  onOpenNotifications: () => void;
  onOpenPrivacy: () => void;
  onOpenHelp: () => void;
  onOpenZones: () => void;
  onOpenPoints: () => void;
  onOpenTrend: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => void;
  needsPasswordSetup?: boolean;
};

export function ProfileView({
  name,
  username,
  avatarDataUrl,
  language,
  reports,
  availablePoints,
  appearance,
  colors,
  isDark,
  onUpdateAvatar,
  onChooseAppearance,
  onOpenNotifications,
  onOpenPrivacy,
  onOpenHelp,
  onOpenZones,
  onOpenPoints,
  onOpenTrend,
  onSignOut,
  onDeleteAccount,
  needsPasswordSetup = false,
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

  const now = new Date();
  const thisMonthCount = reports.filter((r) => {
    const d = new Date(r.timestamp);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;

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

  const statCardStyle: React.CSSProperties = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    boxShadow: isDark
      ? '0 6px 20px rgba(0, 0, 0, 0.28)'
      : '0 4px 16px rgba(0, 0, 0, 0.045)',
  };

  const pointsLabel = language === 'ro' ? 'Puncte' : 'Points';
  const zonesLabel = language === 'ro' ? 'Zone' : 'Zones';

  return (
    <div
      className="tab-enter blob-scroll-pad flex flex-col gap-[18px] px-[20px]"
      style={{ paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))' }}
    >
      <h1
        className="text-[34px] leading-[1.15] font-bold tracking-[-0.8px]"
        style={{ color: colors.text }}
      >
        {t.profileTab}
      </h1>

      {/* 2-Column Asymmetric Profile Header: Left Avatar + Identity | Right 2x2 KPI Grid */}
      <div className="flex items-center gap-[14px]">
        <div className="flex w-[114px] shrink-0 flex-col items-center">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="relative flex h-[92px] w-[92px] items-center justify-center rounded-full border transition-transform active:scale-95"
            style={{
              backgroundColor: isDark ? '#242426' : '#EAEAEF',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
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
              <User size={44} color={isDark ? '#6E6E73' : '#9E9EA4'} fill={isDark ? '#6E6E73' : '#9E9EA4'} />
            )}

            <span
              className="absolute -right-[2px] -bottom-[2px] flex h-[28px] w-[28px] items-center justify-center rounded-full border-2 shadow-[0_2px_8px_rgba(0,0,0,0.28)]"
              style={{
                backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
                borderColor: colors.bg,
              }}
            >
              <Camera
                size={13}
                color={isDark ? '#FFFFFF' : '#1C1C1E'}
                fill={isDark ? '#FFFFFF' : '#1C1C1E'}
              />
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
            className="mt-[12px] w-full truncate text-center text-[19px] leading-tight font-bold tracking-[-0.3px]"
            style={{ color: colors.text }}
          >
            {name || username || 'Blob'}
          </div>

          <div
            className="mt-[2px] w-full truncate text-center text-[13.5px]"
            style={{ color: colors.secondary }}
          >
            @{username || 'user'}
          </div>
        </div>

        {/* Right 2x2 Stat Grid */}
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-[10px]">
          <button
            type="button"
            onClick={onOpenZones}
            className="flex min-h-[104px] flex-col items-center justify-center rounded-[20px] border px-[10px] py-[12px] transition-transform active:scale-[0.97]"
            style={statCardStyle}
          >
            <div
              className="mb-[7px] flex h-[32px] w-[32px] items-center justify-center rounded-full"
              style={{
                backgroundColor: isDark ? 'rgba(48, 209, 88, 0.16)' : '#E6F8EC',
              }}
            >
              <PinDiscIcon size={17} color={isDark ? '#30D158' : GREEN} />
            </div>
            <span
              className="tabular-nums text-[22px] leading-none font-bold"
              style={{ color: colors.text }}
            >
              {reports.length}
            </span>
            <span className="mt-[4px] truncate text-[12px]" style={{ color: colors.secondary }}>
              {zonesLabel}
            </span>
          </button>

          <div
            className="flex min-h-[104px] flex-col items-center justify-center rounded-[20px] border px-[10px] py-[12px]"
            style={statCardStyle}
          >
            <div
              className="mb-[7px] flex h-[32px] w-[32px] items-center justify-center rounded-full"
              style={{
                backgroundColor: isDark ? 'rgba(32, 201, 151, 0.16)' : '#E4F7F2',
              }}
            >
              <LeafFilledIcon size={16} color="#20C997" />
            </div>
            <span
              className="tabular-nums text-[22px] leading-none font-bold"
              style={{ color: colors.text }}
            >
              {ecoScore}
            </span>
            <span className="mt-[4px] truncate text-[12px]" style={{ color: colors.secondary }}>
              {t.ecoScoreLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenPoints}
            className="flex min-h-[104px] flex-col items-center justify-center rounded-[20px] border px-[10px] py-[12px] transition-transform active:scale-[0.97]"
            style={statCardStyle}
          >
            <div
              className="mb-[7px] flex h-[32px] w-[32px] items-center justify-center rounded-full"
              style={{
                backgroundColor: isDark ? 'rgba(255, 159, 10, 0.16)' : '#FFF3E0',
              }}
            >
              <Star size={16} color="#FF9F0A" fill="#FF9F0A" />
            </div>
            <span
              className="tabular-nums text-[22px] leading-none font-bold"
              style={{ color: colors.text }}
            >
              {availablePoints}
            </span>
            <span className="mt-[4px] truncate text-[12px]" style={{ color: colors.secondary }}>
              {pointsLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenTrend}
            className="flex min-h-[104px] flex-col items-center justify-center rounded-[20px] border px-[10px] py-[12px] transition-transform active:scale-[0.97]"
            style={statCardStyle}
          >
            <div
              className="mb-[7px] flex h-[32px] w-[32px] items-center justify-center rounded-full"
              style={{
                backgroundColor: isDark ? 'rgba(10, 132, 255, 0.16)' : '#E5F2FF',
              }}
            >
              <CalendarCheck size={16} color="#0A84FF" />
            </div>
            <span
              className="tabular-nums text-[22px] leading-none font-bold"
              style={{ color: colors.text }}
            >
              {thisMonthCount}
            </span>
            <span className="mt-[4px] truncate text-[12px]" style={{ color: colors.secondary }}>
              {t.thisMonth}
            </span>
          </button>
        </div>
      </div>

      {needsPasswordSetup && (
        <button
          type="button"
          onClick={onOpenPrivacy}
          className="flex items-center gap-[12px] rounded-[20px] border p-[14px] text-left transition-transform active:scale-[0.985]"
          style={{
            backgroundColor: isDark ? 'rgba(40, 205, 65, 0.12)' : '#EEFBF1',
            borderColor: 'rgba(40, 205, 65, 0.35)',
          }}
        >
          <div
            className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[11px]"
            style={{ backgroundColor: 'rgba(40, 205, 65, 0.18)', color: GREEN }}
          >
            <ShieldCheck size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
              {t.legacyProtectTitle}
            </div>
            <div className="mt-[2px] text-[12px] leading-snug" style={{ color: colors.secondary }}>
              {t.legacyProtectDesc}
            </div>
          </div>
          <span
            className="shrink-0 rounded-[10px] px-[10px] py-[6px] text-[12px] font-semibold text-white"
            style={{ backgroundColor: GREEN }}
          >
            {t.legacyProtectAction}
          </span>
        </button>
      )}

      {/* Grouped Settings Card */}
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
        <SettingRow
          icon={<ContrastHalfIcon size={18} color={isDark ? '#30D158' : GREEN} />}
          label={t.appearance}
          value={appearanceValue}
          colors={colors}
          isDark={isDark}
          onClick={onChooseAppearance}
        />

        <div className="ml-[64px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

        <SettingRow
          icon={<Bell size={18} color={isDark ? '#30D158' : GREEN} fill={isDark ? '#30D158' : GREEN} />}
          label={t.notifications}
          colors={colors}
          isDark={isDark}
          onClick={onOpenNotifications}
        />

        <div className="ml-[64px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

        <SettingRow
          icon={<Lock size={18} color={isDark ? '#30D158' : GREEN} fill={isDark ? '#30D158' : GREEN} />}
          label={t.privacyTab}
          colors={colors}
          isDark={isDark}
          onClick={onOpenPrivacy}
        />

        <div className="ml-[64px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

        <SettingRow
          icon={<HelpCircle size={18} color={isDark ? '#30D158' : GREEN} />}
          label={t.help}
          colors={colors}
          isDark={isDark}
          onClick={onOpenHelp}
        />
      </div>

      {/* Sign Out & Delete Account Buttons */}
      <div className="flex flex-col gap-[12px]">
        <button
          type="button"
          onClick={onSignOut}
          className="flex h-[52px] w-full items-center justify-center gap-[8px] rounded-[16px] border text-[16px] font-semibold transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: isDark ? 'rgba(255, 69, 58, 0.16)' : 'rgba(255, 59, 48, 0.08)',
            borderColor: 'rgba(255, 69, 58, 0.28)',
            color: '#FF453A',
          }}
        >
          <LogOut size={18} color="#FF453A" strokeWidth={2.1} />
          <span>{t.signOut}</span>
        </button>

        <button
          type="button"
          onClick={onDeleteAccount}
          className="flex h-[52px] w-full items-center justify-center gap-[8px] rounded-[16px] text-[16px] font-semibold text-white shadow-[0_8px_22px_rgba(255,59,48,0.28)] transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: '#FF453A',
          }}
        >
          <Trash2 size={18} color="#FFFFFF" strokeWidth={2.1} />
          <span>{t.delete}</span>
        </button>
      </div>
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
      className="flex min-h-[60px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-white/[0.04]"
    >
      <div
        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]"
        style={{
          backgroundColor: isDark ? 'rgba(48, 209, 88, 0.15)' : '#E6F8EC',
        }}
      >
        {icon}
      </div>
      <span className="flex-1 text-[15.5px] font-medium" style={{ color: colors.text }}>
        {label}
      </span>
      {value ? (
        <span className="mr-[2px] text-[14px]" style={{ color: colors.secondary }}>
          {value}
        </span>
      ) : null}
      <ChevronRight size={16} strokeWidth={2.2} style={{ color: isDark ? '#5A5A60' : '#C7C7CC' }} />
    </button>
  );
}
