import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronsUpDown,
  Cloud,
  Gift,
  Globe,
  Loader2,
  MapPin,
  Recycle,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react';
import { SegmentedControl } from 'glisse';
import { copy, GREEN, IOS_BLUE, IOS_RED } from '../copy';
import type { CloudKitConfig, Language, ThemeColors } from '../types';
import { FlagRO, FlagUK } from './BlobIcons';
import { getAssetUrl } from '../utils/platform';
import {
  checkUsernameStatus,
  recoverAccountFromCloudKit,
  sanitizeUsername,
} from '../services/cloudkit';

export type OnboardingFinishPayload = {
  firstName: string;
  username: string;
  referralCode?: string;
  isLoginRecovery?: boolean;
  recoveredPoints?: number;
};

type Props = {
  name: string;
  setName: (v: string) => void;
  username: string;
  setUsername: (v: string) => void;
  language: Language;
  setLanguage: (v: Language) => void;
  cloudKitConfig: CloudKitConfig;
  finish: (payload: OnboardingFinishPayload) => Promise<void> | void;
  colors: ThemeColors;
  isDark: boolean;
};

type SetupStep = 'profileSetup' | 'featureShowcase';
type AuthMode = 'create' | 'login';

export function Onboarding({
  name,
  setName,
  username,
  setUsername,
  language,
  setLanguage,
  cloudKitConfig,
  finish,
  colors,
  isDark,
}: Props) {
  const t = copy[language];

  const [step, setStep] = useState<SetupStep>('profileSetup');
  const [authMode, setAuthMode] = useState<AuthMode>('create');
  const [referralCode, setReferralCode] = useState('');
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  // Username availability checking (ported from BlobIOS OnboardingView.swift)
  const [isCheckingUsername, setIsCheckingUsername] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Showcase Animation 1 (Eco Score ring)
  const [animatedRingScore, setAnimatedRingScore] = useState(0);
  // Showcase Animation 2 (Camera simulation)
  const [camFocused, setCamFocused] = useState(false);
  const [camResultVisible, setCamResultVisible] = useState(false);

  const cleanName = name.trim();
  const cleanUser = sanitizeUsername(username);
  const isFirstNameValid = cleanName.length >= 2;
  const isUsernameSyntaxValid =
    cleanUser.length >= 3 &&
    cleanUser.length <= 20 &&
    !username.includes(' ') &&
    username.trim().toLowerCase() === cleanUser;
  const isUsernameValid = isUsernameSyntaxValid && usernameAvailable !== false;
  const isCreateFormValid = isFirstNameValid && isUsernameValid && !isCheckingUsername;
  const isLoginFormValid = cleanUser.length >= 3 && cleanUser.length <= 20 && !isSaving;

  // Debounced CloudKit username availability check (250ms, matching OnboardingView.swift)
  useEffect(() => {
    if (authMode !== 'create') {
      setIsCheckingUsername(false);
      return;
    }

    if (cleanUser.length < 3 || username.includes(' ')) {
      setIsCheckingUsername(false);
      setUsernameAvailable(null);
      return;
    }

    let cancelled = false;
    setIsCheckingUsername(true);
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameStatus(cloudKitConfig, cleanUser);
      if (cancelled) return;
      setIsCheckingUsername(false);
      switch (res.status) {
        case 'available':
          setUsernameAvailable(true);
          setErrorMessage((prev) =>
            prev === t.usernameTaken || prev === t.usernameInvalid ? null : prev
          );
          break;
        case 'owned_by_current':
          setUsernameAvailable(true);
          if (!name.trim() && res.displayName && res.displayName !== cleanUser) {
            setName(res.displayName);
          }
          setErrorMessage(null);
          break;
        case 'taken':
          setUsernameAvailable(false);
          setErrorMessage(t.usernameTaken);
          break;
        case 'invalid':
        case 'reserved':
          setUsernameAvailable(false);
          setErrorMessage(t.usernameInvalid);
          break;
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, cleanUser, authMode, cloudKitConfig, t.usernameTaken, t.usernameInvalid]);

  // Animate Feature Showcase slide 0 / slide 1 when active
  useEffect(() => {
    if (step !== 'featureShowcase') return;
    if (showcaseIndex === 0) {
      setAnimatedRingScore(0);
      const id = window.setTimeout(() => setAnimatedRingScore(9.4), 120);
      return () => window.clearTimeout(id);
    }
    if (showcaseIndex === 1) {
      setCamFocused(false);
      setCamResultVisible(false);
      const t1 = window.setTimeout(() => setCamFocused(true), 250);
      const t2 = window.setTimeout(() => setCamResultVisible(true), 950);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }
  }, [step, showcaseIndex]);

  const toggleLanguage = () => {
    setLanguage(language === 'ro' ? 'en' : 'ro');
  };

  const handleProceedToShowcase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirstNameValid) {
      setErrorMessage(t.nameShort);
      return;
    }
    if (usernameAvailable === false) {
      setErrorMessage(t.usernameTaken);
      return;
    }
    if (!isUsernameValid) {
      setErrorMessage(t.usernameInvalid);
      return;
    }
    setErrorMessage(null);
    setStep('featureShowcase');
  };

  const handleCompleteOnboarding = async () => {
    setIsSaving(true);
    try {
      await finish({
        firstName: cleanName || cleanUser,
        username: cleanUser,
        referralCode: sanitizeUsername(referralCode) || undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoginExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanUser || cleanUser.length < 3) {
      setErrorMessage(t.usernameInvalid);
      return;
    }
    setErrorMessage(null);
    setIsSaving(true);
    try {
      const recovered = await recoverAccountFromCloudKit(cloudKitConfig, cleanUser);
      if (!recovered) {
        setErrorMessage(t.accountNotFound);
        return;
      }
      setName(recovered.displayName);
      setUsername(recovered.username);
      await finish({
        firstName: recovered.displayName,
        username: recovered.username,
        isLoginRecovery: true,
        recoveredPoints: recovered.score,
      });
    } catch {
      setErrorMessage(t.accountNotFound);
    } finally {
      setIsSaving(false);
    }
  };

  const iconColor = isDark ? '#8E8E93' : '#9A9AA0';
  const placeholderClass = isDark ? 'placeholder-[#636366]' : 'placeholder-[#B2B2B7]';

  // --- SCREEN 2: Feature Showcase (BlobIOS/blob/OnboardingView.swift) ---
  if (step === 'featureShowcase') {
    const slides = [
      {
        title: t.feature1Title,
        desc: t.feature1Desc,
      },
      {
        title: t.feature2Title,
        desc: t.feature2Desc,
      },
      {
        title: t.feature3Title,
        desc: t.feature3Desc,
      },
    ];
    const currentSlide = slides[showcaseIndex];

    const ringRadius = 56;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringOffset =
      ringCircumference * (1 - Math.min(10, Math.max(0, animatedRingScore)) / 10);

    return (
      <div
        className="flex min-h-full flex-col justify-between"
        style={{
          backgroundColor: isDark ? colors.bg : '#F5F5F7',
          color: colors.text,
        }}
      >
        <div
          className="px-[22px] pb-[20px]"
          style={{ paddingTop: 'calc(14px + env(safe-area-inset-top, 0px))' }}
        >
          {/* Top Navigation Row: Back + Language + Skip */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep('profileSetup')}
              className="flex items-center gap-[3px] py-[6px] text-[15.5px] font-medium transition-opacity active:opacity-60"
              style={{ color: GREEN }}
            >
              <ChevronLeft size={19} strokeWidth={2.4} />
              <span>{t.backBtn}</span>
            </button>

            <div className="flex items-center gap-[10px]">
              <button
                type="button"
                onClick={toggleLanguage}
                className="flex h-[34px] items-center gap-[5px] rounded-full border px-[10px] text-[12.5px] font-semibold"
                style={{
                  backgroundColor: isDark ? '#242426' : '#FFFFFF',
                  borderColor: colors.border,
                  color: colors.text,
                }}
              >
                {language === 'ro' ? <FlagRO size={15} /> : <FlagUK size={15} />}
                <span>{language === 'ro' ? 'RO' : 'EN'}</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleCompleteOnboarding()}
                className="py-[6px] text-[14.5px] font-semibold transition-opacity active:opacity-60"
                style={{ color: GREEN }}
              >
                {t.skipBtn}
              </button>
            </div>
          </div>

          {/* Header */}
          <div className="mt-[14px] text-center">
            <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.5px]">
              {t.discoverTitle}
            </h1>
            <p
              className="mx-auto mt-[6px] max-w-[315px] text-[14px] leading-[1.38]"
              style={{ color: colors.secondary }}
            >
              {t.discoverSubtitle}
            </p>
          </div>

          {/* Interactive Showcase Box */}
          <div
            className="mt-[22px] flex h-[252px] w-full items-center justify-center overflow-hidden rounded-[24px] border shadow-[0_6px_24px_rgba(0,0,0,0.045)]"
            style={{
              backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
              borderColor: colors.border,
            }}
          >
            {showcaseIndex === 0 && (
              <div className="flex flex-col items-center gap-[10px]">
                <span
                  className="text-[11.5px] font-bold tracking-[0.8px] uppercase"
                  style={{ color: colors.secondary }}
                >
                  {t.eco}
                </span>

                <div className="relative flex h-[138px] w-[138px] items-center justify-center">
                  <svg className="h-full w-full -rotate-90" viewBox="0 0 132 132">
                    <circle
                      cx="66"
                      cy="66"
                      r={ringRadius}
                      fill="none"
                      stroke={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(120,120,128,0.14)'}
                      strokeWidth="11"
                    />
                    <circle
                      cx="66"
                      cy="66"
                      r={ringRadius}
                      fill="none"
                      stroke={GREEN}
                      strokeWidth="11"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      style={{
                        transition: 'stroke-dashoffset 1s cubic-bezier(0.22, 1, 0.36, 1)',
                        filter: 'drop-shadow(0 0 8px rgba(40, 205, 65, 0.35))',
                      }}
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="tabular-nums text-[36px] leading-none font-bold">
                      {animatedRingScore.toFixed(1)}
                    </span>
                    <span className="mt-[2px] text-[12px] font-medium" style={{ color: colors.secondary }}>
                      {t.outOf}
                    </span>
                  </div>
                </div>

                <span className="text-[13.5px] font-semibold" style={{ color: colors.secondary }}>
                  {language === 'ro' ? 'Scor în timp real' : 'Real-time score'}
                </span>
              </div>
            )}

            {showcaseIndex === 1 && (
              <div className="relative flex h-full w-full flex-col items-center justify-between bg-[#101215] p-[16px] text-white">
                {/* 3x3 Camera Rule of Thirds Grid */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-15">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="border border-white/40" />
                  ))}
                </div>

                {/* Camera Top HUD */}
                <div className="relative z-10 flex w-full items-center justify-between text-[11px] font-bold">
                  <span className="rounded-full bg-white/15 px-[8px] py-[2px] text-[#FFD60A]">
                    1x
                  </span>
                  <span className="tracking-wider text-white/75">.LOCAL</span>
                </div>

                {/* Waste Detection Bounding Box */}
                <div className="relative z-10 flex flex-col items-center gap-[8px]">
                  <div
                    className="relative flex h-[88px] w-[88px] items-center justify-center rounded-[14px] border-2 transition-all duration-500"
                    style={{
                      borderColor: camFocused ? '#FFD60A' : 'transparent',
                      transform: camFocused ? 'scale(1)' : 'scale(1.12)',
                      backgroundColor: 'rgba(255,255,255,0.06)',
                    }}
                  >
                    <Camera size={38} color={camFocused ? GREEN : '#E5E5EA'} />
                  </div>

                  {camFocused && (
                    <div className="flex items-center gap-[5px] rounded-full bg-[#FFD60A] px-[10px] py-[4px] text-[11px] font-bold text-black shadow-md">
                      <Recycle size={12} />
                      <span>{language === 'ro' ? 'Deșeu Reciclabil' : 'Recyclable Waste'}</span>
                    </div>
                  )}
                </div>

                {/* Bottom Saved Local Toast */}
                <div
                  className="relative z-10 flex w-full items-center justify-between rounded-[14px] border border-white/15 bg-white/10 px-[12px] py-[9px] backdrop-blur-md transition-all duration-400"
                  style={{
                    opacity: camResultVisible ? 1 : 0,
                    transform: camResultVisible ? 'translateY(0)' : 'translateY(10px)',
                  }}
                >
                  <div className="flex items-center gap-[7px]">
                    <MapPin size={15} color={GREEN} />
                    <span className="text-[12.5px] font-semibold">
                      {language === 'ro' ? 'Salvat local pe hartă' : 'Saved locally on map'}
                    </span>
                  </div>
                  <span
                    className="rounded-full px-[8px] py-[2px] text-[11.5px] font-bold"
                    style={{ backgroundColor: 'rgba(40,205,65,0.2)', color: GREEN }}
                  >
                    +10 {t.pts}
                  </span>
                </div>
              </div>
            )}

            {showcaseIndex === 2 && (
              <div
                className="relative flex h-full w-full flex-col justify-between p-[16px]"
                style={{
                  background: isDark
                    ? 'linear-gradient(145deg, #17212B 0%, #1C1C1E 100%)'
                    : 'linear-gradient(145deg, #E8F5ED 0%, #F4F7FA 100%)',
                }}
              >
                {/* Simulated Map Grid & Pins */}
                <div className="relative flex-1">
                  {[
                    { top: '18%', left: '18%', score: 2, color: GREEN },
                    { top: '38%', left: '54%', score: 5, color: '#FF9F0A' },
                    { top: '20%', left: '76%', score: 8, color: '#FF3B30' },
                    { top: '62%', left: '30%', score: 1, color: GREEN },
                  ].map((pin, idx) => (
                    <div
                      key={idx}
                      className="absolute flex h-[34px] w-[34px] items-center justify-center rounded-full border-2 border-white text-[13px] font-bold text-white shadow-md"
                      style={{
                        top: pin.top,
                        left: pin.left,
                        backgroundColor: pin.color,
                      }}
                    >
                      {pin.score}
                    </div>
                  ))}
                </div>

                {/* Partner Reward Strip */}
                <div
                  className="flex items-center justify-between rounded-[14px] border px-[12px] py-[10px] shadow-sm"
                  style={{
                    backgroundColor: isDark ? '#242426' : '#FFFFFF',
                    borderColor: colors.border,
                  }}
                >
                  <div className="flex items-center gap-[9px]">
                    <div
                      className="flex h-[32px] w-[32px] items-center justify-center rounded-[9px]"
                      style={{ backgroundColor: 'rgba(40,205,65,0.16)' }}
                    >
                      <Gift size={16} color={GREEN} />
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold">Green Bean Roastery</div>
                      <div className="text-[11px]" style={{ color: colors.secondary }}>
                        {language === 'ro' ? 'Ofertă eco parteneri' : 'Eco partner reward'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[12.5px] font-bold" style={{ color: GREEN }}>
                    20 {t.pts}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Text Description */}
          <div className="mt-[20px] px-[8px] text-center">
            <h2 className="text-[21px] font-bold tracking-[-0.3px]">{currentSlide.title}</h2>
            <p
              className="mx-auto mt-[6px] max-w-[320px] text-[14.5px] leading-[1.4]"
              style={{ color: colors.secondary }}
            >
              {currentSlide.desc}
            </p>
          </div>
        </div>

        {/* Pagination Dots + Next / Get Started */}
        <div
          className="px-[22px] pt-[12px]"
          style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="mb-[18px] flex items-center justify-center gap-[8px]">
            {[0, 1, 2].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setShowcaseIndex(idx)}
                aria-label={`Slide ${idx + 1}`}
                className="h-[8px] rounded-full transition-all duration-300"
                style={{
                  width: showcaseIndex === idx ? 24 : 8,
                  backgroundColor:
                    showcaseIndex === idx
                      ? GREEN
                      : isDark
                        ? 'rgba(255,255,255,0.2)'
                        : 'rgba(60,60,67,0.2)',
                }}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => {
              if (showcaseIndex < 2) {
                setShowcaseIndex((i) => i + 1);
              } else {
                void handleCompleteOnboarding();
              }
            }}
            className="flex h-[54px] w-full items-center justify-center gap-[8px] rounded-[16px] text-[17px] font-semibold text-white transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: GREEN,
              boxShadow: '0 8px 20px rgba(40, 205, 65, 0.28)',
            }}
          >
            {isSaving ? (
              <Loader2 size={20} className="animate-spin" />
            ) : showcaseIndex === 2 ? (
              <>
                <span>{t.getStartedBtn}</span>
                <Sparkles size={18} />
              </>
            ) : (
              <>
                <span>{t.continueBtn}</span>
                <ArrowRight size={17} strokeWidth={2.4} />
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // --- SCREEN 1: Profile Setup or Existing Account Login ---
  return (
    <form
      onSubmit={authMode === 'create' ? handleProceedToShowcase : handleLoginExisting}
      className="flex min-h-full flex-col justify-between"
      style={{
        backgroundColor: isDark ? colors.bg : '#F5F5F7',
        color: colors.text,
        backgroundImage: `radial-gradient(circle at 50% 0%, ${
          isDark ? 'rgba(40, 205, 65, 0.16)' : 'rgba(40, 205, 65, 0.08)'
        }, transparent 55%)`,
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
        <div className="mt-[18px] flex flex-col items-center text-center">
          <img
            src={getAssetUrl('assets/blob-logo.png')}
            alt="Blob"
            className="h-[82px] w-[82px] rounded-[20px] object-contain drop-shadow-[0_10px_18px_rgba(0,153,77,0.22)]"
          />

          <h1
            className="mt-[16px] text-[30px] leading-[1.15] font-bold tracking-[-0.6px] text-balance"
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

        {/* Sign Up / Log In Mode Switcher */}
        <div className="mt-[20px]">
          <SegmentedControl
            size="md"
            className="blob-full-segmented"
            value={authMode}
            onValueChange={(v) => {
              setAuthMode(v as AuthMode);
              setErrorMessage(null);
            }}
            items={[
              { value: 'create', label: t.createAccountTab },
              { value: 'login', label: t.loginAccountTab },
            ]}
          />
        </div>

        {authMode === 'create' ? (
          <div className="mt-[18px]">
            <div
              className="mb-[8px] ml-[8px] text-[12px] font-medium tracking-[0.45px] uppercase"
              style={{ color: isDark ? colors.secondary : '#7D7D82' }}
            >
              {t.profileSetup}
            </div>

            <div
              className="overflow-hidden rounded-[20px] border transition-colors"
              style={{
                backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
                borderColor: isCreateFormValid
                  ? 'rgba(40, 205, 65, 0.7)'
                  : colors.border,
                boxShadow: isCreateFormValid
                  ? '0 6px 20px rgba(40, 205, 65, 0.14)'
                  : '0 4px 18px rgba(0, 0, 0, 0.04)',
              }}
            >
              {/* Row 1: Language */}
              <button
                type="button"
                onClick={toggleLanguage}
                className="flex min-h-[53px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-black/[0.03]"
              >
                <Globe size={19} color={IOS_BLUE} strokeWidth={1.85} />
                <span className="flex-1 text-[16px]" style={{ color: colors.text }}>
                  {t.language}
                </span>
                <span className="flex items-center gap-[7px]">
                  {language === 'ro' ? <FlagRO size={17} /> : <FlagUK size={17} />}
                  <span className="text-[15.5px] font-medium" style={{ color: GREEN }}>
                    {t.languageName}
                  </span>
                  <ChevronsUpDown size={14} color={GREEN} />
                </span>
              </button>

              <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

              {/* Row 2: First Name */}
              <div className="flex min-h-[53px] items-center gap-[12px] px-[16px]">
                <User
                  size={18}
                  color={isFirstNameValid ? GREEN : iconColor}
                  fill={isFirstNameValid ? GREEN : iconColor}
                />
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
                {name.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setName('')}
                    aria-label="Clear first name"
                    className="opacity-55 hover:opacity-90"
                  >
                    <XCircle size={17} color={iconColor} />
                  </button>
                )}
                {isFirstNameValid && <CheckCircle2 size={18} color={GREEN} />}
              </div>

              <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

              {/* Row 3: Username with debounced CloudKit uniqueness check */}
              <div className="flex min-h-[53px] items-center gap-[12px] px-[16px]">
                <span
                  className="w-[18px] text-center text-[17.5px] font-semibold"
                  style={{
                    color:
                      usernameAvailable === false
                        ? IOS_RED
                        : isUsernameValid && usernameAvailable === true
                          ? GREEN
                          : iconColor,
                  }}
                >
                  @
                </span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(sanitizeUsername(e.target.value));
                  }}
                  placeholder={t.usernamePlaceholder}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  maxLength={20}
                  className={`w-full bg-transparent py-[12px] text-[16px] ${placeholderClass} outline-none`}
                  style={{ color: colors.text }}
                />
                {isCheckingUsername ? (
                  <Loader2 size={17} color={iconColor} className="shrink-0 animate-spin" />
                ) : (
                  <>
                    {username.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUsername('');
                          setUsernameAvailable(null);
                          setErrorMessage(null);
                        }}
                        aria-label="Clear username"
                        className="opacity-55 hover:opacity-90"
                      >
                        <XCircle size={17} color={iconColor} />
                      </button>
                    )}
                    {isUsernameValid && usernameAvailable === true && (
                      <CheckCircle2 size={18} color={GREEN} className="shrink-0" />
                    )}
                    {usernameAvailable === false && (
                      <AlertTriangle size={18} color={IOS_RED} className="shrink-0" />
                    )}
                  </>
                )}
              </div>

              <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

              {/* Row 4: Optional Referral / Friend Code (+5 pts) */}
              <div className="flex min-h-[50px] items-center gap-[12px] px-[16px]">
                <Gift
                  size={17}
                  color={referralCode.trim() ? '#FF9F0A' : iconColor}
                  className="shrink-0"
                />
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(sanitizeUsername(e.target.value))}
                  placeholder={t.referralCodePlaceholder}
                  autoCapitalize="none"
                  autoCorrect="off"
                  maxLength={20}
                  className={`w-full bg-transparent py-[11px] text-[14.5px] ${placeholderClass} outline-none`}
                  style={{ color: colors.text }}
                />
                {referralCode.trim().length > 0 && (
                  <span
                    className="shrink-0 rounded-full px-[8px] py-[2px] text-[11px] font-bold"
                    style={{
                      backgroundColor: 'rgba(255, 159, 10, 0.14)',
                      color: '#FF9F0A',
                    }}
                  >
                    {t.referralBonusTag}
                  </span>
                )}
              </div>

              {/* CloudKit & Device Security Footer Row */}
              <div
                className="flex items-center gap-[9px] border-t px-[16px] py-[10px]"
                style={{
                  borderColor: colors.border,
                  backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(120,120,128,0.06)',
                }}
              >
                <Cloud size={15} color={GREEN} className="shrink-0" />
                <span className="text-[11.5px]" style={{ color: colors.secondary }}>
                  {t.signedSecurityFooter}
                </span>
              </div>
            </div>

            {errorMessage && (
              <p className="mt-[10px] px-[8px] text-[12.5px] font-medium" style={{ color: IOS_RED }}>
                {errorMessage}
              </p>
            )}
          </div>
        ) : (
          /* Existing Account Recovery / Sign In Card */
          <div className="mt-[18px]">
            <div
              className="mb-[8px] ml-[8px] text-[12px] font-medium tracking-[0.45px] uppercase"
              style={{ color: isDark ? colors.secondary : '#7D7D82' }}
            >
              {t.recoverAccountTitle}
            </div>

            <div
              className="overflow-hidden rounded-[20px] border p-[16px]"
              style={{
                backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
                borderColor: colors.border,
                boxShadow: '0 4px 18px rgba(0,0,0,0.04)',
              }}
            >
              <p className="text-[13.5px] leading-[1.4]" style={{ color: colors.secondary }}>
                {t.recoverAccountHint}
              </p>

              <div
                className="mt-[12px] flex min-h-[50px] items-center gap-[10px] rounded-[14px] border px-[14px]"
                style={{
                  backgroundColor: isDark ? '#242426' : '#F6F6F9',
                  borderColor: colors.border,
                }}
              >
                <span className="text-[17px] font-semibold" style={{ color: iconColor }}>
                  @
                </span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(sanitizeUsername(e.target.value));
                    setErrorMessage(null);
                  }}
                  placeholder={t.usernamePlaceholder}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  maxLength={20}
                  className={`w-full bg-transparent py-[11px] text-[16px] ${placeholderClass} outline-none`}
                  style={{ color: colors.text }}
                />
              </div>

              <div className="mt-[12px] flex items-center gap-[8px]">
                <Cloud size={15} color={GREEN} />
                <span className="text-[11.5px]" style={{ color: colors.secondary }}>
                  {t.signedSecurityFooter}
                </span>
              </div>
            </div>

            {errorMessage && (
              <p className="mt-[10px] px-[8px] text-[12.5px] font-medium" style={{ color: IOS_RED }}>
                {errorMessage}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom Sticky Continue / Sign In Area */}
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
          disabled={authMode === 'create' ? !isCreateFormValid : !isLoginFormValid}
          className="flex h-[54px] w-full items-center justify-center gap-[8px] rounded-[16px] text-[17px] font-semibold transition-all duration-200 active:scale-[0.98]"
          style={{
            backgroundColor: (authMode === 'create' ? isCreateFormValid : isLoginFormValid)
              ? GREEN
              : isDark
                ? '#2C2C2E'
                : '#D2D2D7',
            color: (authMode === 'create' ? isCreateFormValid : isLoginFormValid)
              ? '#FFFFFF'
              : isDark
                ? 'rgba(255, 255, 255, 0.45)'
                : '#FFFFFF',
            boxShadow: (authMode === 'create' ? isCreateFormValid : isLoginFormValid)
              ? '0 8px 20px rgba(40, 205, 65, 0.28)'
              : 'none',
          }}
        >
          {isSaving ? (
            <Loader2 size={20} className="animate-spin" />
          ) : (
            <>
              <span>{authMode === 'create' ? t.continueBtn : t.recoverAccountBtn}</span>
              <ArrowRight size={17} strokeWidth={2.4} />
            </>
          )}
        </button>

        <p
          className="mx-auto mt-[10px] max-w-[330px] text-center text-[11.5px] leading-[1.35]"
          style={{ color: isDark ? colors.secondary : '#9A9AA0' }}
        >
          {t.cloudkitOnboardingFootnote}
        </p>
      </div>
    </form>
  );
}
