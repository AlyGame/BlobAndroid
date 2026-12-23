import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  User,
  XCircle,
} from 'lucide-react';
import { Sheet } from 'glisse';
import { copy, GREEN, IOS_BLUE, IOS_RED } from '../copy';
import type { Language, ThemeColors } from '../types';
import { FlagRO, FlagUK, ShieldLockIcon } from './BlobIcons';
import { getAssetUrl } from '../utils/platform';
import { useModalOverlay } from '../utils/modalOverlay';
import {
  checkUsernameStatus,
  loadCloudKitConfig,
  validateUsernameFormat,
  type UsernameStatus,
} from '../services/cloudkit';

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

type LanguageOption = {
  code: Language;
  name: string;
  region: string;
  flag: React.ReactNode;
};

const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'en',
    name: 'English',
    region: 'United Kingdom · EN',
    flag: <FlagUK size={26} />,
  },
  {
    code: 'ro',
    name: 'Română',
    region: 'România · RO',
    flag: <FlagRO size={26} />,
  },
];

export function Onboarding({
  name,
  setName,
  username,
  setUsername,
  language,
  setLanguage,
  finish,
  isDark,
}: Props) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [touchedSubmit, setTouchedSubmit] = useState(false);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus | 'checking' | 'idle'>('idle');
  const [usernameRetryTick, setUsernameRetryTick] = useState(0);
  useModalOverlay(languageSheetOpen);

  const t = copy[language];

  const cleanName = name.trim();
  const formatCheck = validateUsernameFormat(username);

  useEffect(() => {
    if (!username) {
      setUsernameStatus('idle');
      return;
    }
    const validation = validateUsernameFormat(username);
    if (!validation.valid) {
      setUsernameStatus(
        validation.status === 'reserved'
          ? { status: 'reserved', reason: validation.reason }
          : { status: 'invalid', reason: validation.reason }
      );
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    setUsernameStatus('checking');

    const timer = window.setTimeout(() => {
      activeController = new AbortController();
      const cfg = loadCloudKitConfig();
      checkUsernameStatus(cfg, username, { signal: activeController.signal })
        .then((res) => {
          if (!cancelled) setUsernameStatus(res);
        })
        .catch((err) => {
          if (cancelled || activeController?.signal.aborted) return;
          setUsernameStatus({
            status: 'error',
            message: err instanceof Error ? err.message : undefined,
          });
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      activeController?.abort();
    };
  }, [username, usernameRetryTick]);

  // Retry automatically ONLY when recovering from a network/CloudKit error
  useEffect(() => {
    const onOnline = () => {
      setUsernameStatus((current) => {
        if (typeof current === 'object' && current.status === 'error') {
          setUsernameRetryTick((t) => t + 1);
        }
        return current;
      });
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  const isUsernameAvailable =
    usernameStatus !== 'idle' &&
    usernameStatus !== 'checking' &&
    (
      usernameStatus.status === 'available' ||
      usernameStatus.status === 'ownedByCurrent'
    );
  const isLoginMode =
    typeof usernameStatus === 'object' && usernameStatus.status === 'takenByOther';
  const isNameValid = isLoginMode || cleanName.length >= 2;
  const isUsernameValid =
    formatCheck.valid && (isUsernameAvailable || isLoginMode);
  const isPasswordValid = password.length >= 6;
  const isConfirmValid =
    isLoginMode || (confirmPassword.length >= 6 && confirmPassword === password);
  const isFormValid = isNameValid && isUsernameValid && isPasswordValid && isConfirmValid;

  const usernameInlineError = (() => {
    if (!username) return '';
    if (!formatCheck.valid) {
      if (formatCheck.reason === 'whitespace') {
        return language === 'ro'
          ? 'Numele de utilizator nu poate conține spații.'
          : 'Username cannot contain spaces.';
      }
      if (formatCheck.reason === 'characters') {
        return language === 'ro'
          ? 'Folosește doar litere mici (a-z), cifre (0-9), underscore (_) și punct (.).'
          : 'Use only lowercase letters (a-z), numbers (0-9), underscore (_), and dot (.).';
      }
      if (formatCheck.reason === 'prohibited') {
        return language === 'ro'
          ? 'Acest nume de utilizator nu este permis.'
          : 'This username is not allowed.';
      }
      if (formatCheck.reason === 'reserved') {
        return language === 'ro'
          ? 'Acest nume de utilizator este rezervat.'
          : 'This username is reserved.';
      }
      if (formatCheck.reason === 'length') {
        return language === 'ro'
          ? 'Numele de utilizator trebuie să aibă între 3 și 20 de caractere.'
          : 'Username must be between 3 and 20 characters.';
      }
    }
    if (usernameStatus !== 'idle' && usernameStatus !== 'checking') {
      if (usernameStatus.status === 'error') {
        return language === 'ro'
          ? 'Nu am putut verifica disponibilitatea în Apple CloudKit. Verifică conexiunea și încearcă din nou.'
          : 'Could not verify availability in Apple CloudKit. Check your connection and try again.';
      }
      if (usernameStatus.status === 'takenByOther') {
        return language === 'ro'
          ? 'Acest nume de utilizator este deja folosit.'
          : 'This username is already taken.';
      }
    }
    return '';
  })();

  const mismatchError =
    confirmPassword.length > 0 && confirmPassword !== password ? t.passwordMismatch : '';
  const shortPasswordError =
    touchedSubmit && password.length > 0 && password.length < 6 ? t.passwordShort : '';
  const shortNameError =
    touchedSubmit && cleanName.length > 0 && cleanName.length < 2 ? t.nameShort : '';
  const activeInlineError =
    usernameInlineError || mismatchError || shortPasswordError || shortNameError;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouchedSubmit(true);
    if (!isFormValid) return;
    finish(password, false);
  };

  const handleSelectLanguage = (code: Language) => {
    setLanguage(code);
    setLanguageSheetOpen(false);
  };

  const iconColor = '#8E8E93';
  const borderColor = 'rgba(255, 255, 255, 0.09)';

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="relative isolate flex min-h-full flex-col justify-between overflow-x-clip bg-black text-white"
        style={{ backgroundColor: '#000000', color: '#FFFFFF' }}
      >
        {/* Ambient emerald brand glow behind header & status bar */}
        <div
          aria-hidden="true"
          className={`onboarding-glow pointer-events-none absolute inset-x-0 top-0 z-0 overflow-hidden ${
            isDark ? 'onboarding-glow--dark' : 'onboarding-glow--light'
          }`}
          style={{ height: 'calc(290px + env(safe-area-inset-top, 0px))' }}
        >
          <div className="onboarding-glow-orb onboarding-glow-orb-a" />
          <div className="onboarding-glow-orb onboarding-glow-orb-b" />
        </div>

        <div
          className="relative z-10 px-[22px] pb-[24px]"
          style={{ paddingTop: 'calc(36px + env(safe-area-inset-top, 0px))' }}
        >
          {/* Center App Icon + Title */}
          <div className="flex flex-col items-center text-center">
            <img
              src={getAssetUrl('assets/blob-logo.png')}
              alt="Blob"
              className="h-[84px] w-[84px] object-contain"
            />

            <h1 className="mt-[20px] text-[30px] leading-[1.15] font-bold tracking-[-0.6px] text-white text-balance">
              {t.welcome}
            </h1>

            <p className="mt-[8px] max-w-[305px] text-[14.5px] leading-[1.4] text-[#8E8E93]">
              {t.subtitle}
            </p>
          </div>

          {/* PROFILE SETUP Section */}
          <div className="mt-[32px]">
            <div className="mb-[8px] ml-[8px] text-[12px] font-medium tracking-[0.45px] text-[#8E8E93] uppercase">
              {t.profileSetup}
            </div>

            <div
              className="overflow-hidden rounded-[22px] border"
              style={{
                backgroundColor: '#1C1C1E',
                borderColor,
              }}
            >
              {/* Row 1: Language (Single Source of Truth) */}
              <button
                type="button"
                onClick={() => setLanguageSheetOpen(true)}
                className="flex min-h-[56px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-white/[0.06]"
                aria-haspopup="dialog"
                aria-expanded={languageSheetOpen}
              >
                <Globe size={19} color={IOS_BLUE} strokeWidth={1.85} />
                <span className="flex-1 text-[16px] text-white">{t.language}</span>
                <span className="flex items-center gap-[8px]">
                  {language === 'ro' ? <FlagRO size={18} /> : <FlagUK size={18} />}
                  <span className="text-[15.5px] font-medium text-[#30D158]">
                    {t.languageName}
                  </span>
                  <ChevronRight size={16} strokeWidth={2.2} color="#636366" />
                </span>
              </button>

              <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: borderColor }} />

              {!isLoginMode && (
                <>
                  {/* Row 2: First Name */}
                  <div className="flex min-h-[54px] items-center gap-[13px] px-[16px]">
                    <User size={18} color={iconColor} fill={iconColor} />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t.firstName}
                      maxLength={32}
                      autoComplete="given-name"
                      className="w-full bg-transparent py-[12px] text-[16px] text-white placeholder-[#636366] outline-none"
                    />
                  </div>

                  <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: borderColor }} />
                </>
              )}

              {/* Row 3: Username */}
              <div className="flex min-h-[54px] items-center gap-[13px] px-[16px]">
                <span
                  className="w-[18px] text-center text-[17.5px] font-semibold"
                  style={{ color: iconColor }}
                >
                  @
                </span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t.usernamePlaceholder}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  maxLength={24}
                  className="w-full bg-transparent py-[12px] text-[16px] text-white placeholder-[#636366] outline-none"
                />
                {usernameStatus === 'checking' && (
                  <Loader2 size={16} className="shrink-0 animate-spin text-[#8E8E93]" />
                )}
                {usernameStatus !== 'idle' &&
                  usernameStatus !== 'checking' &&
                  (usernameStatus.status === 'available' ||
                    usernameStatus.status === 'ownedByCurrent') && (
                    <span className="flex shrink-0 items-center gap-1 text-[12px] font-medium text-[#30D158]">
                      <CheckCircle2 size={15} />
                      {language === 'ro' ? 'Disponibil' : 'Available'}
                    </span>
                  )}
                {usernameStatus !== 'idle' &&
                  usernameStatus !== 'checking' &&
                  (usernameStatus.status === 'takenByOther' ||
                    usernameStatus.status === 'reserved' ||
                    usernameStatus.status === 'invalid' ||
                    usernameStatus.status === 'error') && (
                    <span
                      className={`flex shrink-0 items-center gap-1 text-[12px] font-medium ${
                        usernameStatus.status === 'takenByOther' ? 'text-[#30D158]' : 'text-[#FF453A]'
                      }`}
                    >
                      {usernameStatus.status === 'takenByOther' ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                      {usernameStatus.status === 'takenByOther'
                        ? language === 'ro'
                          ? 'Cont existent'
                          : 'Existing account'
                        : usernameStatus.status === 'reserved'
                        ? language === 'ro'
                          ? 'Rezervat'
                          : 'Reserved'
                        : usernameStatus.status === 'invalid'
                          ? language === 'ro'
                            ? 'Invalid'
                            : 'Invalid'
                          : usernameStatus.status === 'error'
                            ? language === 'ro'
                              ? 'Eroare'
                              : 'Error'
                            : language === 'ro'
                              ? 'Ocupat'
                              : 'Taken'}
                    </span>
                  )}
              </div>

              <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: borderColor }} />

              {/* Row 4: Password */}
              <div className="flex min-h-[54px] items-center gap-[13px] px-[16px]">
                <Lock size={17} color={iconColor} fill={iconColor} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.passwordPlaceholder}
                  autoComplete={isLoginMode ? 'current-password' : 'new-password'}
                  className="w-full bg-transparent py-[12px] text-[16px] text-white placeholder-[#636366] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition-opacity active:opacity-60"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {!isLoginMode && (
                <>
                  <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: borderColor }} />

                  {/* Row 5: Confirm password */}
                  <div className="flex min-h-[54px] items-center gap-[13px] px-[16px]">
                    <ShieldLockIcon size={18} color={iconColor} />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t.confirmPasswordPlaceholder}
                      autoComplete="new-password"
                      className="w-full bg-transparent py-[12px] text-[16px] text-white placeholder-[#636366] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition-opacity active:opacity-60"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </>
              )}
            </div>

            {activeInlineError && (
              <div className="mt-[10px] flex items-center justify-between gap-2 px-[8px]">
                <p className="text-[12.5px] font-medium" style={{ color: IOS_RED }}>
                  {activeInlineError}
                </p>
                {typeof usernameStatus === 'object' && usernameStatus.status === 'error' && (
                  <button
                    type="button"
                    onClick={() => setUsernameRetryTick((tick) => tick + 1)}
                    className="shrink-0 text-[12.5px] font-semibold text-[#30D158] active:opacity-70"
                  >
                    {language === 'ro' ? 'Reîncearcă' : 'Retry'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Sticky Continue Area */}
        <div
          className="sticky bottom-0 z-10 border-t px-[22px] pt-[16px]"
          style={{
            backgroundColor: '#000000',
            borderColor: 'rgba(255, 255, 255, 0.08)',
            paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <button
            type="submit"
            disabled={!isFormValid}
            className={`flex h-[56px] w-full items-center justify-center gap-[8px] rounded-full text-[17px] font-semibold transition-all duration-200 ${
              isFormValid ? 'active:scale-[0.98]' : 'cursor-default'
            }`}
            style={{
              backgroundColor: isFormValid ? GREEN : '#2C2C2E',
              color: isFormValid ? '#FFFFFF' : 'rgba(255, 255, 255, 0.42)',
              boxShadow: isFormValid ? '0 8px 22px rgba(40, 205, 65, 0.24)' : 'none',
            }}
          >
            <span>{t.continueBtn}</span>
            <ArrowRight size={17} strokeWidth={2.4} />
          </button>

          <p className="mx-auto mt-[12px] max-w-[330px] text-center text-[11.5px] leading-[1.35] text-[#8E8E93]">
            {t.cloudkitOnboardingFootnote}
          </p>
        </div>
      </form>

      {/* Dark-Themed Language Picker Sheet */}
      <Sheet
        open={languageSheetOpen}
        onOpenChange={setLanguageSheetOpen}
        handle
        closeButton
        title={t.language}
      >
        <div className="flex flex-col gap-[10px] pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
          <div
            className="overflow-hidden rounded-[20px] border"
            style={{
              backgroundColor: '#2C2C2E',
              borderColor: 'rgba(255, 255, 255, 0.08)',
            }}
          >
            {LANGUAGE_OPTIONS.map((option, idx) => {
              const selected = language === option.code;
              return (
                <React.Fragment key={option.code}>
                  {idx > 0 && (
                    <div
                      className="ml-[60px] h-[0.5px]"
                      style={{ backgroundColor: 'rgba(255, 255, 255, 0.09)' }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectLanguage(option.code)}
                    className="flex min-h-[66px] w-full items-center gap-[14px] px-[16px] text-left transition-colors active:bg-white/[0.08]"
                    role="radio"
                    aria-checked={selected}
                  >
                    <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-white/[0.06]">
                      {option.flag}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[16px] font-semibold text-white">
                        {option.name}
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93]">{option.region}</div>
                    </div>
                    {selected && (
                      <div
                        className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full"
                        style={{ backgroundColor: 'rgba(48, 209, 88, 0.18)' }}
                      >
                        <Check size={16} color="#30D158" strokeWidth={2.75} />
                      </div>
                    )}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </Sheet>
    </>
  );
}
