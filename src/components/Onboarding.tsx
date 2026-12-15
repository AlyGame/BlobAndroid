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
  Eye,
  EyeOff,
  Gift,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Recycle,
  ShieldCheck,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react';
import { SegmentedControl } from 'glisse';
import { copy, GREEN, IOS_BLUE, IOS_RED } from '../copy';
import type { CloudKitConfig, Language, RewardRedemption, ThemeColors } from '../types';
import { FlagRO, FlagUK } from './BlobIcons';
import { getAssetUrl } from '../utils/platform';
import {
  authenticateAndRecoverAccount,
  checkUsernameStatus,
  generateRecoveryCode,
  hashSecretPBKDF2,
  initCloudKitAppleAuth,
  recoverLegacyIOSWithAppleID,
  sanitizeUsername,
  upgradeLegacyAccountCredentials,
  verifyAndDecodeTransferToken,
  type AppleICloudSession,
} from '../services/cloudkit';

export type OnboardingFinishPayload = {
  firstName: string;
  username: string;
  passwordHash?: string;
  recoveryCodeHash?: string;
  recoveryCodePreview?: string;
  referralCode?: string;
  isLoginRecovery?: boolean;
  recoveredPoints?: number;
  restoredRedemptions?: RewardRedemption[];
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
type RecoveryMethod = 'password' | 'recoveryCode' | 'transferToken' | 'legacyIos';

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
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Login / Phone Switch / Legacy iOS state
  const [recoveryMethod, setRecoveryMethod] = useState<RecoveryMethod>('password');
  const [loginSecret, setLoginSecret] = useState('');
  const [transferToken, setTransferToken] = useState('');
  const [showLoginSecret, setShowLoginSecret] = useState(false);
  const [legacyHintPrompt, setLegacyHintPrompt] = useState(false);
  const [appleSession, setAppleSession] = useState<AppleICloudSession | null>(null);
  const [isCheckingLegacyICloud, setIsCheckingLegacyICloud] = useState(false);
  const [legacyVerifiedAccount, setLegacyVerifiedAccount] = useState<{
    username: string;
    displayName: string;
    score: number;
    hasPassword: boolean;
    passwordHash?: string;
    recoveryCodeHash?: string;
    ownerICloudID: string;
  } | null>(null);
  const [legacyNewPassword, setLegacyNewPassword] = useState('');
  const [legacyConfirmPassword, setLegacyConfirmPassword] = useState('');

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
  const isPasswordValid = password.length >= 6;
  const isConfirmValid = confirmPassword === password && isPasswordValid;
  const isCreateFormValid =
    isFirstNameValid && isUsernameValid && isPasswordValid && isConfirmValid && !isCheckingUsername;

  const isLegacyPasswordReady =
    legacyVerifiedAccount !== null &&
    (legacyVerifiedAccount.hasPassword ||
      (legacyNewPassword.length >= 6 && legacyConfirmPassword === legacyNewPassword));

  const isLoginFormValid =
    recoveryMethod === 'transferToken'
      ? transferToken.trim().startsWith('BLOB1.') && loginSecret.trim().length >= 4 && !isSaving
      : recoveryMethod === 'legacyIos'
        ? isLegacyPasswordReady && !isSaving
        : cleanUser.length >= 3 &&
          cleanUser.length <= 20 &&
          loginSecret.trim().length >= 4 &&
          !isSaving;

  // Debounced CloudKit + local vault username availability check (250ms)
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

  // Mount Apple CloudKit Web Auth for existing BlobIOS iCloud recovery
  useEffect(() => {
    if (authMode !== 'login' || recoveryMethod !== 'legacyIos' || !cloudKitConfig.enabled) {
      return;
    }

    let cleanupFn: (() => void) | undefined;
    let active = true;

    const verifySession = async (session: AppleICloudSession) => {
      if (!active) return;
      setAppleSession(session);
      setIsCheckingLegacyICloud(true);
      setErrorMessage(null);
      try {
        const res = await recoverLegacyIOSWithAppleID(
          cloudKitConfig,
          session.userRecordName,
          cleanUser.length >= 3 ? cleanUser : undefined
        );
        if (!active) return;
        if (res.ok) {
          setLegacyVerifiedAccount({
            username: res.username,
            displayName: res.displayName,
            score: res.score,
            hasPassword: res.hasPassword,
            passwordHash: res.passwordHash,
            recoveryCodeHash: res.recoveryCodeHash,
            ownerICloudID: res.ownerICloudID,
          });
          setUsername(res.username);
          if (!name.trim()) setName(res.displayName);
          setErrorMessage(null);
        } else {
          setLegacyVerifiedAccount(null);
          setErrorMessage(
            res.reason === 'not_owner'
              ? t.legacyIosNotOwner
              : res.reason === 'not_found'
                ? t.legacyIosNotFound
                : t.legacyIosICloudNoCloudKit
          );
        }
      } finally {
        if (active) setIsCheckingLegacyICloud(false);
      }
    };

    if (appleSession) {
      void verifySession(appleSession);
      return;
    }

    void initCloudKitAppleAuth(
      cloudKitConfig,
      'blob-ck-apple-signin',
      isDark,
      (session) => {
        void verifySession(session);
      }
    ).then((res) => {
      cleanupFn = res.cleanup;
      if (!res.ok && active && res.message) {
        setErrorMessage(res.message);
      }
    });

    return () => {
      active = false;
      cleanupFn?.();
    };
  }, [
    authMode,
    recoveryMethod,
    cloudKitConfig,
    isDark,
    appleSession,
    cleanUser,
    t.legacyIosNotOwner,
    t.legacyIosNotFound,
    t.legacyIosICloudNoCloudKit,
  ]);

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
    if (!isPasswordValid) {
      setErrorMessage(t.passwordShort);
      return;
    }
    if (!isConfirmValid) {
      setErrorMessage(t.passwordMismatch);
      return;
    }
    setErrorMessage(null);
    setStep('featureShowcase');
  };

  const handleCompleteOnboarding = async () => {
    setIsSaving(true);
    try {
      const recoveryCode = generateRecoveryCode();
      const [passwordHash, recoveryCodeHash] = await Promise.all([
        hashSecretPBKDF2(password),
        hashSecretPBKDF2(recoveryCode),
      ]);
      await finish({
        firstName: cleanName || cleanUser,
        username: cleanUser,
        passwordHash,
        recoveryCodeHash,
        recoveryCodePreview: recoveryCode,
        referralCode: sanitizeUsername(referralCode) || undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoginExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLegacyHintPrompt(false);

    if (recoveryMethod === 'legacyIos') {
      if (!legacyVerifiedAccount) {
        setErrorMessage(t.legacyIosNotFound);
        return;
      }
      if (!legacyVerifiedAccount.hasPassword) {
        if (legacyNewPassword.length < 6) {
          setErrorMessage(t.passwordShort);
          return;
        }
        if (legacyConfirmPassword !== legacyNewPassword) {
          setErrorMessage(t.passwordMismatch);
          return;
        }
      }
      setIsSaving(true);
      try {
        let finalPwHash = legacyVerifiedAccount.passwordHash;
        let finalRecHash = legacyVerifiedAccount.recoveryCodeHash;
        let recPreview: string | undefined;

        if (!legacyVerifiedAccount.hasPassword) {
          const recCode = generateRecoveryCode();
          const [pwHash, recHash] = await Promise.all([
            hashSecretPBKDF2(legacyNewPassword),
            hashSecretPBKDF2(recCode),
          ]);
          finalPwHash = pwHash;
          finalRecHash = recHash;
          recPreview = recCode;
          await upgradeLegacyAccountCredentials(cloudKitConfig, {
            username: legacyVerifiedAccount.username,
            displayName: legacyVerifiedAccount.displayName,
            passwordHash: pwHash,
            recoveryCodeHash: recHash,
            score: legacyVerifiedAccount.score,
            ownerICloudID: legacyVerifiedAccount.ownerICloudID,
          }).catch(() => {});
        }

        setName(legacyVerifiedAccount.displayName);
        setUsername(legacyVerifiedAccount.username);
        await finish({
          firstName: legacyVerifiedAccount.displayName,
          username: legacyVerifiedAccount.username,
          passwordHash: finalPwHash,
          recoveryCodeHash: finalRecHash,
          recoveryCodePreview: recPreview,
          isLoginRecovery: true,
          recoveredPoints: legacyVerifiedAccount.score,
        });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (recoveryMethod === 'transferToken') {
      if (!transferToken.trim().startsWith('BLOB1.')) {
        setErrorMessage(t.invalidBackupCode);
        return;
      }
      if (!loginSecret.trim()) {
        setErrorMessage(t.invalidBackupCode);
        return;
      }
      setIsSaving(true);
      try {
        const guessRecovery = /^BLOB-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(loginSecret.trim());
        const decoded = await verifyAndDecodeTransferToken(
          transferToken,
          loginSecret,
          guessRecovery ? 'recoveryCode' : 'password'
        );
        if (!decoded.ok) {
          setErrorMessage(t.invalidBackupCode);
          return;
        }
        setName(decoded.displayName);
        setUsername(decoded.username);
        await finish({
          firstName: decoded.displayName,
          username: decoded.username,
          passwordHash: decoded.passwordHash,
          recoveryCodeHash: decoded.recoveryCodeHash,
          isLoginRecovery: true,
          recoveredPoints: decoded.availablePoints,
          restoredRedemptions: decoded.redemptions,
        });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (!cleanUser || cleanUser.length < 3) {
      setErrorMessage(t.usernameInvalid);
      return;
    }
    if (!loginSecret.trim()) {
      setErrorMessage(t.invalidAccountPassword);
      return;
    }

    setIsSaving(true);
    try {
      const recovered = await authenticateAndRecoverAccount(
        cloudKitConfig,
        cleanUser,
        loginSecret,
        recoveryMethod === 'recoveryCode' ? 'recoveryCode' : 'password'
      );
      if (!recovered.ok) {
        if (recovered.reason === 'legacy_ios_needs_icloud') {
          setLegacyHintPrompt(true);
          setErrorMessage(t.legacyIosPrompt);
        } else {
          setErrorMessage(
            recovered.reason === 'not_found' ? t.accountNotFound : t.invalidAccountPassword
          );
        }
        return;
      }
      setName(recovered.displayName);
      setUsername(recovered.username);
      await finish({
        firstName: recovered.displayName,
        username: recovered.username,
        passwordHash: recovered.passwordHash,
        recoveryCodeHash: recovered.recoveryCodeHash,
        recoveryCodePreview: recovered.recoveryCodePreview,
        isLoginRecovery: true,
        recoveredPoints: recovered.score,
      });
    } catch {
      setErrorMessage(t.invalidAccountPassword);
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
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-15">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="border border-white/40" />
                  ))}
                </div>

                <div className="relative z-10 flex w-full items-center justify-between text-[11px] font-bold">
                  <span className="rounded-full bg-white/15 px-[8px] py-[2px] text-[#FFD60A]">
                    1x
                  </span>
                  <span className="tracking-wider text-white/75">.LOCAL</span>
                </div>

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

  // --- SCREEN 1: Profile Setup or Verified Existing Account Login ---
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
        <div className="mt-[14px] flex flex-col items-center text-center">
          <img
            src={getAssetUrl('assets/blob-logo.png')}
            alt="Blob"
            className="h-[74px] w-[74px] rounded-[18px] object-contain drop-shadow-[0_10px_18px_rgba(0,153,77,0.22)]"
          />

          <h1
            className="mt-[14px] text-[28px] leading-[1.15] font-bold tracking-[-0.6px] text-balance"
            style={{ color: colors.text }}
          >
            {t.welcome}
          </h1>

          <p
            className="mt-[6px] max-w-[305px] text-[14px] leading-[1.38]"
            style={{ color: isDark ? colors.secondary : '#7D7D82' }}
          >
            {t.subtitle}
          </p>
        </div>

        {/* Sign Up / Log In Mode Switcher */}
        <div className="mt-[18px]">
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
          <div className="mt-[16px]">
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
                className="flex min-h-[50px] w-full items-center gap-[13px] px-[16px] text-left transition-colors active:bg-black/[0.03]"
              >
                <Globe size={18} color={IOS_BLUE} strokeWidth={1.85} />
                <span className="flex-1 text-[15.5px]" style={{ color: colors.text }}>
                  {t.language}
                </span>
                <span className="flex items-center gap-[7px]">
                  {language === 'ro' ? <FlagRO size={16} /> : <FlagUK size={16} />}
                  <span className="text-[15px] font-medium" style={{ color: GREEN }}>
                    {t.languageName}
                  </span>
                  <ChevronsUpDown size={14} color={GREEN} />
                </span>
              </button>

              <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

              {/* Row 2: First Name */}
              <div className="flex min-h-[50px] items-center gap-[12px] px-[16px]">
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
                  className={`w-full bg-transparent py-[11px] text-[15.5px] ${placeholderClass} outline-none`}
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
              <div className="flex min-h-[50px] items-center gap-[12px] px-[16px]">
                <span
                  className="w-[18px] text-center text-[17px] font-semibold"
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
                  className={`w-full bg-transparent py-[11px] text-[15.5px] ${placeholderClass} outline-none`}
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

              {/* Row 4: Account Password (prevents username hijacking) */}
              <div className="flex min-h-[50px] items-center gap-[12px] px-[16px]">
                <Lock size={17} color={isPasswordValid ? GREEN : iconColor} className="shrink-0" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder={t.passwordPlaceholder}
                  autoComplete="new-password"
                  maxLength={64}
                  className={`w-full bg-transparent py-[11px] text-[15.5px] ${placeholderClass} outline-none`}
                  style={{ color: colors.text }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="opacity-60 hover:opacity-100"
                >
                  {showPassword ? (
                    <EyeOff size={17} color={iconColor} />
                  ) : (
                    <Eye size={17} color={iconColor} />
                  )}
                </button>
              </div>

              <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

              {/* Row 5: Confirm Password */}
              <div className="flex min-h-[50px] items-center gap-[12px] px-[16px]">
                <ShieldCheck
                  size={17}
                  color={
                    confirmPassword.length > 0
                      ? isConfirmValid
                        ? GREEN
                        : IOS_RED
                      : iconColor
                  }
                  className="shrink-0"
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder={t.confirmPasswordPlaceholder}
                  autoComplete="new-password"
                  maxLength={64}
                  className={`w-full bg-transparent py-[11px] text-[15.5px] ${placeholderClass} outline-none`}
                  style={{ color: colors.text }}
                />
                {isConfirmValid && <CheckCircle2 size={18} color={GREEN} className="shrink-0" />}
              </div>

              <div className="ml-[48px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

              {/* Row 6: Optional Referral / Friend Code (+5 pts) */}
              <div className="flex min-h-[48px] items-center gap-[12px] px-[16px]">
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
                  className={`w-full bg-transparent py-[10px] text-[14.5px] ${placeholderClass} outline-none`}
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
          /* Existing Account Ownership-Verified Login / Phone Switch */
          <div className="mt-[16px]">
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
              <p className="text-[13px] leading-[1.4]" style={{ color: colors.secondary }}>
                {recoveryMethod === 'transferToken'
                  ? t.importBackupPlaceholder
                  : recoveryMethod === 'legacyIos'
                    ? t.legacyIosICloudHint
                    : t.recoverAccountHint}
              </p>

              {recoveryMethod === 'legacyIos' ? (
                <div className="mt-[12px] flex flex-col gap-[10px]">
                  <div
                    className="flex min-h-[46px] items-center gap-[10px] rounded-[14px] border px-[14px]"
                    style={{
                      backgroundColor: isDark ? '#242426' : '#F6F6F9',
                      borderColor: colors.border,
                    }}
                  >
                    <span className="text-[16px] font-semibold" style={{ color: iconColor }}>
                      @
                    </span>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => {
                        setUsername(sanitizeUsername(e.target.value));
                        setErrorMessage(null);
                      }}
                      placeholder={`${t.usernamePlaceholder} (opțional)`}
                      autoCapitalize="none"
                      autoCorrect="off"
                      maxLength={20}
                      className={`w-full bg-transparent py-[10px] text-[14.5px] ${placeholderClass} outline-none`}
                      style={{ color: colors.text }}
                    />
                  </div>

                  {!cloudKitConfig.enabled ? (
                    <div
                      className="rounded-[12px] border p-[12px] text-[12.5px] leading-[1.45]"
                      style={{
                        borderColor: 'rgba(255, 159, 10, 0.35)',
                        backgroundColor: 'rgba(255, 159, 10, 0.1)',
                        color: colors.text,
                      }}
                    >
                      {t.legacyIosICloudNoCloudKit}
                    </div>
                  ) : (
                    <div
                      className="flex flex-col items-center gap-[8px] rounded-[14px] border p-[12px]"
                      style={{
                        backgroundColor: isDark ? '#242426' : '#F6F6F9',
                        borderColor: legacyVerifiedAccount
                          ? 'rgba(40, 205, 65, 0.5)'
                          : colors.border,
                      }}
                    >
                      <div id="blob-ck-apple-signin" className="min-h-[40px]" />
                      {isCheckingLegacyICloud && (
                        <div className="flex items-center gap-[6px] text-[12px]" style={{ color: colors.secondary }}>
                          <Loader2 size={14} className="animate-spin" />
                          <span>CloudKit...</span>
                        </div>
                      )}
                      {legacyVerifiedAccount && (
                        <div className="w-full rounded-[10px] border border-[#28CD41]/35 bg-[#28CD41]/10 px-[12px] py-[9px]">
                          <div className="flex items-center gap-[6px] text-[13px] font-semibold" style={{ color: GREEN }}>
                            <CheckCircle2 size={15} />
                            <span>
                              {t.legacyIosVerifiedPrefix}: @{legacyVerifiedAccount.username}
                            </span>
                          </div>
                          <div className="mt-[2px] text-[12px] tabular-nums" style={{ color: colors.text }}>
                            {legacyVerifiedAccount.displayName} · {legacyVerifiedAccount.score} {t.points}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {legacyVerifiedAccount && !legacyVerifiedAccount.hasPassword && (
                    <div className="flex flex-col gap-[8px]">
                      <div
                        className="flex min-h-[46px] items-center gap-[10px] rounded-[14px] border px-[14px]"
                        style={{
                          backgroundColor: isDark ? '#242426' : '#F6F6F9',
                          borderColor: colors.border,
                        }}
                      >
                        <Lock size={16} color={legacyNewPassword.length >= 6 ? GREEN : iconColor} className="shrink-0" />
                        <input
                          type={showLoginSecret ? 'text' : 'password'}
                          value={legacyNewPassword}
                          onChange={(e) => {
                            setLegacyNewPassword(e.target.value);
                            setErrorMessage(null);
                          }}
                          placeholder={t.passwordPlaceholder}
                          autoComplete="new-password"
                          className={`w-full bg-transparent py-[9px] text-[14.5px] ${placeholderClass} outline-none`}
                          style={{ color: colors.text }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginSecret((v) => !v)}
                          aria-label="Toggle password visibility"
                          className="opacity-60 hover:opacity-100"
                        >
                          {showLoginSecret ? (
                            <EyeOff size={16} color={iconColor} />
                          ) : (
                            <Eye size={16} color={iconColor} />
                          )}
                        </button>
                      </div>
                      <div
                        className="flex min-h-[46px] items-center gap-[10px] rounded-[14px] border px-[14px]"
                        style={{
                          backgroundColor: isDark ? '#242426' : '#F6F6F9',
                          borderColor: colors.border,
                        }}
                      >
                        <ShieldCheck
                          size={16}
                          color={
                            legacyConfirmPassword && legacyConfirmPassword === legacyNewPassword
                              ? GREEN
                              : iconColor
                          }
                          className="shrink-0"
                        />
                        <input
                          type={showLoginSecret ? 'text' : 'password'}
                          value={legacyConfirmPassword}
                          onChange={(e) => {
                            setLegacyConfirmPassword(e.target.value);
                            setErrorMessage(null);
                          }}
                          placeholder={t.confirmPasswordPlaceholder}
                          autoComplete="new-password"
                          className={`w-full bg-transparent py-[9px] text-[14.5px] ${placeholderClass} outline-none`}
                          style={{ color: colors.text }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : recoveryMethod !== 'transferToken' ? (
                <div className="mt-[12px] flex flex-col gap-[10px]">
                  <div
                    className="flex min-h-[48px] items-center gap-[10px] rounded-[14px] border px-[14px]"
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
                        setLegacyHintPrompt(false);
                        setErrorMessage(null);
                      }}
                      placeholder={t.usernamePlaceholder}
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="username"
                      maxLength={20}
                      className={`w-full bg-transparent py-[10px] text-[15.5px] ${placeholderClass} outline-none`}
                      style={{ color: colors.text }}
                    />
                  </div>

                  <div
                    className="flex min-h-[48px] items-center gap-[10px] rounded-[14px] border px-[14px]"
                    style={{
                      backgroundColor: isDark ? '#242426' : '#F6F6F9',
                      borderColor: colors.border,
                    }}
                  >
                    {recoveryMethod === 'recoveryCode' ? (
                      <KeyRound size={17} color={iconColor} className="shrink-0" />
                    ) : (
                      <Lock size={17} color={iconColor} className="shrink-0" />
                    )}
                    <input
                      type={
                        recoveryMethod === 'recoveryCode' || showLoginSecret
                          ? 'text'
                          : 'password'
                      }
                      value={loginSecret}
                      onChange={(e) => {
                        setLoginSecret(e.target.value);
                        setErrorMessage(null);
                      }}
                      placeholder={
                        recoveryMethod === 'recoveryCode'
                          ? t.recoveryCodePlaceholder
                          : t.verifyPasswordLabel
                      }
                      autoComplete={recoveryMethod === 'password' ? 'current-password' : 'off'}
                      autoCapitalize={recoveryMethod === 'recoveryCode' ? 'characters' : 'none'}
                      className={`w-full bg-transparent py-[10px] text-[15.5px] ${placeholderClass} outline-none`}
                      style={{ color: colors.text }}
                    />
                    {recoveryMethod === 'password' && (
                      <button
                        type="button"
                        onClick={() => setShowLoginSecret((v) => !v)}
                        aria-label="Toggle password visibility"
                        className="opacity-60 hover:opacity-100"
                      >
                        {showLoginSecret ? (
                          <EyeOff size={16} color={iconColor} />
                        ) : (
                          <Eye size={16} color={iconColor} />
                        )}
                      </button>
                    )}
                  </div>

                  {legacyHintPrompt && (
                    <div
                      className="rounded-[12px] border p-[11px]"
                      style={{
                        borderColor: 'rgba(40, 205, 65, 0.35)',
                        backgroundColor: 'rgba(40, 205, 65, 0.08)',
                      }}
                    >
                      <p className="text-[12px] leading-[1.4]" style={{ color: colors.text }}>
                        {t.legacyIosPrompt}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryMethod('legacyIos');
                          setLegacyHintPrompt(false);
                          setErrorMessage(null);
                        }}
                        className="mt-[8px] inline-flex items-center gap-[6px] rounded-[9px] px-[12px] py-[7px] text-[12.5px] font-semibold text-white"
                        style={{ backgroundColor: GREEN }}
                      >
                        <Cloud size={14} />
                        <span>{t.legacyIosSwitchBtn}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-[12px] flex flex-col gap-[10px]">
                  <textarea
                    value={transferToken}
                    onChange={(e) => {
                      setTransferToken(e.target.value);
                      setErrorMessage(null);
                    }}
                    placeholder="BLOB1...."
                    rows={3}
                    className={`w-full rounded-[14px] border p-[12px] font-mono text-[12px] ${placeholderClass} outline-none`}
                    style={{
                      backgroundColor: isDark ? '#242426' : '#F6F6F9',
                      borderColor: colors.border,
                      color: colors.text,
                    }}
                  />
                  <div
                    className="flex min-h-[46px] items-center gap-[10px] rounded-[14px] border px-[14px]"
                    style={{
                      backgroundColor: isDark ? '#242426' : '#F6F6F9',
                      borderColor: colors.border,
                    }}
                  >
                    <Lock size={16} color={iconColor} className="shrink-0" />
                    <input
                      type={showLoginSecret ? 'text' : 'password'}
                      value={loginSecret}
                      onChange={(e) => {
                        setLoginSecret(e.target.value);
                        setErrorMessage(null);
                      }}
                      placeholder={`${t.password} / ${t.recoveryCodeLabel}`}
                      className={`w-full bg-transparent py-[10px] text-[14.5px] ${placeholderClass} outline-none`}
                      style={{ color: colors.text }}
                    />
                  </div>
                </div>
              )}

              <div className="mt-[12px] flex flex-col gap-[6px]">
                {recoveryMethod !== 'password' && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMethod('password');
                      setLoginSecret('');
                      setLegacyHintPrompt(false);
                      setErrorMessage(null);
                    }}
                    className="text-left text-[12.5px] font-medium hover:underline"
                    style={{ color: GREEN }}
                  >
                    {t.usePasswordToggle}
                  </button>
                )}

                {recoveryMethod !== 'recoveryCode' && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMethod('recoveryCode');
                      setLoginSecret('');
                      setLegacyHintPrompt(false);
                      setErrorMessage(null);
                    }}
                    className="text-left text-[12.5px] font-medium hover:underline"
                    style={{ color: GREEN }}
                  >
                    {t.useRecoveryCodeToggle}
                  </button>
                )}

                {recoveryMethod !== 'legacyIos' && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMethod('legacyIos');
                      setLegacyHintPrompt(false);
                      setErrorMessage(null);
                    }}
                    className="text-left text-[12.5px] font-medium hover:underline"
                    style={{ color: IOS_BLUE }}
                  >
                    {t.legacyIosTab} · {t.legacyIosSwitchBtn}
                  </button>
                )}

                {recoveryMethod !== 'transferToken' && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMethod('transferToken');
                      setLoginSecret('');
                      setLegacyHintPrompt(false);
                      setErrorMessage(null);
                    }}
                    className="text-left text-[12.5px] font-medium hover:underline"
                    style={{ color: IOS_BLUE }}
                  >
                    {t.importBackupToggle}
                  </button>
                )}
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
              <span>
                {authMode === 'create'
                  ? t.continueBtn
                  : recoveryMethod === 'legacyIos' && legacyVerifiedAccount && !legacyVerifiedAccount.hasPassword
                    ? t.legacyIosSetPasswordBtn
                    : t.recoverAccountBtn}
              </span>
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
