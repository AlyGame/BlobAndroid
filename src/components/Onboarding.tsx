import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Globe,
  Lock,
  User,
} from 'lucide-react';
import { copy, GREEN, IOS_BLUE, IOS_RED } from '../copy';
import type { Language, ThemeColors } from '../types';
import { FlagRO, FlagUK, ShieldLockIcon } from './BlobIcons';
import { getAssetUrl } from '../utils/platform';

type Props = {
  name: string;
  setName: (v: string) => void;
  username: string;
  setUsername: (v: string) => void;
  language: Language;
  setLanguage: (v: Language) => void;
  finish: (password: string, includeDemoData: boolean) => void;
  colors: ThemeColors;
  isDark: boolean;
};

export function Onboarding({
  name,
  setName,
  username,
  setUsername,
  language,
  setLanguage,
  finish,
  colors,
  isDark,
}: Props) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [touchedSubmit, setTouchedSubmit] = useState(false);
  const t = copy[language];

  const cleanName = name.trim();
  const cleanUsername = username.trim();
  const isNameValid = cleanName.length >= 2;
  const isUsernameValid = cleanUsername.length >= 1;
  const isPasswordValid = password.length >= 6;
  const isConfirmValid = confirmPassword.length >= 6 && confirmPassword === password;
  const isFormValid = isNameValid && isUsernameValid && isPasswordValid && isConfirmValid;

  const mismatchError =
    confirmPassword.length > 0 && confirmPassword !== password ? t.passwordMismatch : '';
  const shortPasswordError =
    touchedSubmit && password.length > 0 && password.length < 6 ? t.passwordShort : '';
  const shortNameError =
    touchedSubmit && cleanName.length > 0 && cleanName.length < 2 ? t.nameShort : '';
  const activeInlineError = mismatchError || shortPasswordError || shortNameError;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouchedSubmit(true);
    if (!isFormValid) return;
    finish(password, false);
  };

  const toggleLanguage = () => {
    setLanguage(language === 'ro' ? 'en' : 'ro');
  };

  const iconColor = isDark ? '#8E8E93' : '#9A9AA0';
  const placeholderClass = isDark ? 'placeholder-[#636366]' : 'placeholder-[#B2B2B7]';

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-full flex-col justify-between"
      style={{
        backgroundColor: isDark ? colors.bg : '#F5F5F7',
        color: colors.text,
      }}
    >
      <div
        className="px-[22px] pb-[24px]"
        style={{ paddingTop: 'calc(14px + env(safe-area-inset-top, 0px))' }}
      >
        {/* Top-Right Language Pill */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={toggleLanguage}
            className="flex h-[40px] items-center gap-[7px] rounded-full border px-[14px] text-[13.5px] font-semibold shadow-[0_6px_20px_rgba(0,0,0,0.08)] transition-transform active:scale-95"
            style={{
              backgroundColor: isDark ? '#242426' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.03)',
              color: colors.text,
            }}
            aria-label={t.language}
          >
            {language === 'ro' ? <FlagRO size={18} /> : <FlagUK size={18} />}
            <span>{language === 'ro' ? 'RO' : 'EN'}</span>
            <ChevronDown size={14} strokeWidth={2.3} style={{ color: colors.text }} />
          </button>
        </div>

        {/* Center App Icon + Title */}
        <div className="mt-[22px] flex flex-col items-center text-center">
          <img
            src={getAssetUrl('assets/blob-logo.png')}
            alt="Blob"
            className="h-[82px] w-[82px] object-contain drop-shadow-[0_10px_18px_rgba(0,153,77,0.22)]"
          />

          <h1
            className="mt-[18px] text-[30px] leading-[1.15] font-bold tracking-[-0.6px] text-balance"
            style={{ color: colors.text }}
          >
            {t.welcome}
          </h1>

          <p
            className="mt-[8px] max-w-[305px] text-[14.5px] leading-[1.38]"
            style={{ color: isDark ? colors.secondary : '#7D7D82' }}
          >
            {t.subtitle}
          </p>
        </div>

        {/* PROFILE SETUP Section */}
        <div className="mt-[28px]">
          <div
            className="mb-[8px] ml-[8px] text-[12px] font-medium tracking-[0.45px] uppercase"
            style={{ color: isDark ? colors.secondary : '#7D7D82' }}
          >
            {t.profileSetup}
          </div>

          <div
            className="overflow-hidden rounded-[22px] shadow-[0_6px_24px_rgba(0,0,0,0.045)]"
            style={{
              backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
            }}
          >
            {/* Row 1: Language */}
            <button
              type="button"
              onClick={toggleLanguage}
              className="flex min-h-[55px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-black/[0.03]"
            >
              <Globe size={19} color={IOS_BLUE} strokeWidth={1.85} />
              <span className="flex-1 text-[16px]" style={{ color: colors.text }}>
                {t.language}
              </span>
              <span className="flex items-center gap-[7px]">
                {language === 'ro' ? <FlagRO size={17} /> : <FlagUK size={17} />}
                <span className="text-[15.5px] font-medium" style={{ color: '#1EB854' }}>
                  {t.languageName}
                </span>
                <ChevronsUpDown size={14} color="#1EB854" />
              </span>
            </button>

            <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            {/* Row 2: First Name */}
            <div className="flex min-h-[53px] items-center gap-[13px] px-[16px]">
              <User size={18} color={iconColor} fill={iconColor} />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.firstName}
                maxLength={32}
                autoComplete="given-name"
                className={`w-full bg-transparent py-[12px] text-[16px] ${placeholderClass} outline-none`}
                style={{ color: colors.text }}
              />
            </div>

            <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            {/* Row 3: Username */}
            <div className="flex min-h-[53px] items-center gap-[13px] px-[16px]">
              <span
                className="w-[18px] text-center text-[17.5px] font-semibold"
                style={{ color: iconColor }}
              >
                @
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) =>
                  setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))
                }
                placeholder={t.usernamePlaceholder}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                maxLength={24}
                className={`w-full bg-transparent py-[12px] text-[16px] ${placeholderClass} outline-none`}
                style={{ color: colors.text }}
              />
            </div>

            <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            {/* Row 4: Password */}
            <div className="flex min-h-[53px] items-center gap-[13px] px-[16px]">
              <Lock size={17} color={iconColor} fill={iconColor} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                autoComplete="new-password"
                className={`w-full bg-transparent py-[12px] text-[16px] ${placeholderClass} outline-none`}
                style={{ color: colors.text }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full transition-opacity active:opacity-60"
                style={{ color: iconColor }}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            {/* Row 5: Confirm password */}
            <div className="flex min-h-[53px] items-center gap-[13px] px-[16px]">
              <ShieldLockIcon size={18} color={iconColor} />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.confirmPasswordPlaceholder}
                autoComplete="new-password"
                className={`w-full bg-transparent py-[12px] text-[16px] ${placeholderClass} outline-none`}
                style={{ color: colors.text }}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full transition-opacity active:opacity-60"
                style={{ color: iconColor }}
                aria-label="Toggle confirm password visibility"
              >
                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {activeInlineError && (
            <p className="mt-[10px] px-[8px] text-[12.5px] font-medium" style={{ color: IOS_RED }}>
              {activeInlineError}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Sticky Continue Area */}
      <div
        className="sticky bottom-0 border-t px-[22px] pt-[16px] backdrop-blur-xl"
        style={{
          backgroundColor: isDark ? 'rgba(28, 28, 30, 0.92)' : 'rgba(246, 246, 248, 0.94)',
          borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)',
          paddingBottom: 'calc(18px + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <button
          type="submit"
          disabled={!isFormValid}
          className={`flex h-[56px] w-full items-center justify-center gap-[8px] rounded-full text-[17px] font-semibold transition-all duration-200 ${
            isFormValid ? 'active:scale-[0.98]' : 'cursor-default'
          }`}
          style={{
            backgroundColor: isFormValid
              ? GREEN
              : isDark
                ? '#2C2C2E'
                : '#D2D2D7',
            color: isFormValid
              ? '#FFFFFF'
              : isDark
                ? 'rgba(255, 255, 255, 0.45)'
                : '#FFFFFF',
            boxShadow: isFormValid ? '0 8px 20px rgba(40, 205, 65, 0.28)' : 'none',
          }}
        >
          <span>{t.continueBtn}</span>
          <ArrowRight size={17} strokeWidth={2.4} />
        </button>

        <p
          className="mx-auto mt-[11px] max-w-[330px] text-center text-[11.5px] leading-[1.35]"
          style={{ color: isDark ? colors.secondary : '#9A9AA0' }}
        >
          {t.cloudkitOnboardingFootnote}
        </p>
      </div>
    </form>
  );
}
