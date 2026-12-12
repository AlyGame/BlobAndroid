import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronsUpDown,
  Database,
  Eye,
  EyeOff,
  Globe,
  Lock,
  User,
} from 'lucide-react';
import { copy, GREEN, IOS_BLUE } from '../copy';
import type { Language, ThemeColors } from '../types';
import { FlagRO, FlagUK } from './BlobIcons';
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
  const [showPassword, setShowPassword] = useState(false);
  const [includeDemoData, setIncludeDemoData] = useState(true);
  const t = copy[language];

  const hasCustomInput = name.trim().length > 0 || username.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    finish(password, includeDemoData);
  };

  const toggleLanguage = () => {
    setLanguage(language === 'ro' ? 'en' : 'ro');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-full flex-col justify-between"
      style={{
        backgroundColor: isDark ? colors.bg : '#F4F4F6',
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
            className="flex h-[38px] items-center gap-[7px] rounded-full px-[13px] text-[13.5px] font-semibold shadow-[0_4px_16px_rgba(0,0,0,0.08)] transition-transform active:scale-95"
            style={{
              backgroundColor: isDark ? '#242426' : '#FFFFFF',
              color: colors.text,
            }}
            aria-label={t.language}
          >
            {language === 'ro' ? <FlagRO size={18} /> : <FlagUK size={18} />}
            <span>{language === 'ro' ? 'RO' : 'EN'}</span>
            <ChevronDown size={14} strokeWidth={2.4} style={{ color: colors.text }} />
          </button>
        </div>

        {/* Center App Icon + Title */}
        <div className="mt-[22px] flex flex-col items-center text-center">
          <img
            src={getAssetUrl('assets/blob-logo.png')}
            alt="Blob"
            className="h-[82px] w-[82px] rounded-[21px] object-cover shadow-[0_10px_24px_rgba(0,153,77,0.22)]"
          />

          <h1
            className="mt-[20px] text-[30px] leading-[1.15] font-bold tracking-[-0.6px] text-balance"
            style={{ color: colors.text }}
          >
            {t.welcome}
          </h1>

          <p
            className="mt-[8px] max-w-[310px] text-[14.5px] leading-[1.4]"
            style={{ color: colors.secondary }}
          >
            {t.subtitle}
          </p>
        </div>

        {/* DEMO SIGN IN Section */}
        <div className="mt-[28px]">
          <div
            className="mb-[8px] ml-[6px] text-[12px] font-semibold tracking-[0.5px] uppercase"
            style={{ color: colors.secondary }}
          >
            {t.demoSetup}
          </div>

          <div
            className="overflow-hidden rounded-[20px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
            style={{
              backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
            }}
          >
            {/* Row 1: Language */}
            <button
              type="button"
              onClick={toggleLanguage}
              className="flex min-h-[52px] w-full items-center gap-[12px] px-[16px] text-left transition-colors active:bg-black/[0.03]"
            >
              <Globe size={19} color={IOS_BLUE} strokeWidth={1.9} />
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

            <div className="ml-[47px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            {/* Row 2: First Name */}
            <div className="flex min-h-[52px] items-center gap-[12px] px-[16px]">
              <User size={19} color="#8E8E93" fill="#8E8E93" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${t.firstName} (Alex)`}
                maxLength={32}
                autoComplete="given-name"
                className="w-full bg-transparent py-[12px] text-[16px] placeholder-[#B0B0B5] outline-none"
                style={{ color: colors.text }}
              />
            </div>

            <div className="ml-[47px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            {/* Row 3: Username */}
            <div className="flex min-h-[52px] items-center gap-[12px] px-[16px]">
              <span className="w-[19px] text-center text-[18px] font-semibold text-[#8E8E93]">
                @
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) =>
                  setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))
                }
                placeholder="alex_eco"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                maxLength={24}
                className="w-full bg-transparent py-[12px] text-[16px] placeholder-[#B0B0B5] outline-none"
                style={{ color: colors.text }}
              />
            </div>

            <div className="ml-[47px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            {/* Row 4: Optional Demo Password */}
            <div className="flex min-h-[52px] items-center gap-[12px] px-[16px]">
              <Lock size={18} color="#8E8E93" fill="#8E8E93" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.passwordOptional}
                autoComplete="new-password"
                className="w-full bg-transparent py-[12px] text-[16px] placeholder-[#B0B0B5] outline-none"
                style={{ color: colors.text }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="flex h-[34px] w-[34px] items-center justify-center rounded-full text-[#8E8E93] transition-opacity active:opacity-60"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <div className="ml-[47px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            {/* Row 5: Include Demo Data Switch */}
            <div className="flex min-h-[54px] items-center gap-[12px] px-[16px]">
              <Database size={18} color={GREEN} strokeWidth={2} />
              <span className="flex-1 text-[15.5px]" style={{ color: colors.text }}>
                {t.includeDemoData}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={includeDemoData}
                aria-label={t.includeDemoData}
                onClick={() => setIncludeDemoData((v) => !v)}
                className="relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors"
                style={{
                  backgroundColor: includeDemoData ? GREEN : isDark ? '#3A3A3C' : '#D1D1D6',
                }}
              >
                <span
                  className="absolute top-[3px] left-[3px] h-[24px] w-[24px] rounded-full bg-white shadow transition-transform"
                  style={{
                    transform: includeDemoData ? 'translateX(20px)' : 'translateX(0)',
                  }}
                />
              </button>
            </div>
          </div>

          <p
            className="mt-[10px] px-[6px] text-[12.5px] leading-[1.35]"
            style={{ color: colors.secondary }}
          >
            {t.demoQuickHint}
          </p>
        </div>
      </div>

      {/* Bottom Sticky Demo Sign-In Area */}
      <div
        className="sticky bottom-0 border-t px-[22px] pt-[16px] backdrop-blur-xl"
        style={{
          backgroundColor: isDark ? 'rgba(28, 28, 30, 0.9)' : 'rgba(249, 249, 251, 0.92)',
          borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)',
          paddingBottom: 'calc(18px + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <button
          type="submit"
          className="flex h-[54px] w-full items-center justify-center gap-[8px] rounded-full text-[17px] font-semibold text-white transition-all duration-200 active:scale-[0.98]"
          style={{
            backgroundColor: GREEN,
            boxShadow: '0 8px 20px rgba(40, 205, 65, 0.28)',
          }}
        >
          <span>{hasCustomInput ? t.continueDemo : t.enterDemo}</span>
          <ArrowRight size={18} strokeWidth={2.4} />
        </button>

        <p
          className="mt-[10px] w-full text-center text-[11.5px] leading-[1.35]"
          style={{ color: colors.secondary }}
        >
          {t.demoFootnote}
        </p>
      </div>
    </form>
  );
}
