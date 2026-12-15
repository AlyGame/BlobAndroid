import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Cloud,
  Eye,
  EyeOff,
  Fingerprint,
  Loader2,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { copy, GREEN } from '../copy';
import type { Language, ThemeColors } from '../types';
import {
  authenticatePasskey,
  isPasskeyRegistered,
  registerPasskey,
} from '../services/passkey';
import { verifySecretHash } from '../services/cloudkit';
import { getAssetUrl } from '../utils/platform';

type Props = {
  name: string;
  username: string;
  passwordHash?: string;
  recoveryCodeHash?: string;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  onSuccess: () => void;
  onSwitchAccount: () => void;
};

export function LoginView({
  name,
  username,
  passwordHash,
  recoveryCodeHash,
  language,
  colors,
  isDark,
  onSuccess,
  onSwitchAccount,
}: Props) {
  const t = copy[language];
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isPasskeyProcessing, setIsPasskeyProcessing] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const cleanUsername = username.trim() || 'blob';
  const displayName = name.trim() || cleanUsername;
  const avatarInitial = displayName.charAt(0).toUpperCase() || 'B';
  const hasPasskey = isPasskeyRegistered(cleanUsername);
  const requiresPassword = Boolean(passwordHash || recoveryCodeHash);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const handlePasskey = async () => {
    setIsPasskeyProcessing(true);
    setErrorMessage(null);
    try {
      if (hasPasskey) {
        await authenticatePasskey();
      } else {
        await registerPasskey(cleanUsername, displayName);
      }
      onSuccess();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : language === 'ro'
            ? 'Autentificarea biometrică a eșuat.'
            : 'Biometric authentication failed.'
      );
    } finally {
      setIsPasskeyProcessing(false);
    }
  };

  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!requiresPassword) {
      setIsAuthenticating(true);
      window.setTimeout(() => {
        setIsAuthenticating(false);
        onSuccess();
      }, 150);
      return;
    }

    if (!passwordInput.trim()) {
      setErrorMessage(t.invalidAccountPassword);
      return;
    }

    setIsAuthenticating(true);
    try {
      const okPw = passwordHash
        ? await verifySecretHash(passwordInput, passwordHash)
        : false;
      const okRec =
        !okPw && recoveryCodeHash
          ? await verifySecretHash(passwordInput.trim().toUpperCase(), recoveryCodeHash)
          : false;

      if (!okPw && !okRec) {
        setErrorMessage(t.invalidAccountPassword);
        return;
      }
      onSuccess();
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div
      className="relative flex min-h-full flex-col justify-center overflow-y-auto px-[24px] py-[40px]"
      style={{
        backgroundColor: colors.bg,
        color: colors.text,
        backgroundImage: `radial-gradient(circle at 50% 0%, ${
          isDark ? 'rgba(40, 205, 65, 0.18)' : 'rgba(40, 205, 65, 0.09)'
        }, transparent 58%)`,
      }}
    >
      <div
        className="mx-auto flex w-full max-w-[392px] flex-col items-center transition-all duration-500"
        style={{
          opacity: mounted ? 1 : 0,
          transform: mounted ? 'translateY(0) scale(1)' : 'translateY(10px) scale(0.97)',
        }}
      >
        {/* Logo Hero */}
        <div className="relative flex items-center justify-center">
          <div
            className="absolute h-[116px] w-[116px] rounded-full blur-xl"
            style={{ backgroundColor: 'rgba(40, 205, 65, 0.16)' }}
          />
          <img
            src={getAssetUrl('assets/blob-logo.png')}
            alt="Blob"
            className="relative h-[88px] w-[88px] rounded-[22px] object-contain shadow-[0_10px_24px_rgba(0,0,0,0.16)]"
          />
        </div>

        <h1
          className="mt-[20px] text-center text-[28px] leading-[1.18] font-bold tracking-[-0.5px]"
          style={{ color: colors.text }}
        >
          {t.welcomeBack}
        </h1>

        <p className="mt-[6px] text-center text-[15px]" style={{ color: colors.secondary }}>
          {t.hello}{' '}
          <span className="font-semibold" style={{ color: GREEN }}>
            {displayName}
          </span>
        </p>

        {/* Glass Login Card */}
        <form
          onSubmit={handlePasswordUnlock}
          className="mt-[28px] flex w-full flex-col gap-[14px] rounded-[24px] border p-[20px] backdrop-blur-xl"
          style={{
            backgroundColor: isDark ? 'rgba(28, 28, 30, 0.85)' : 'rgba(255, 255, 255, 0.88)',
            borderColor: colors.border,
            boxShadow: isDark
              ? '0 14px 36px rgba(0,0,0,0.4)'
              : '0 14px 36px rgba(0,0,0,0.07)',
          }}
        >
          {/* Recognized & Signed Profile Row */}
          <div
            className="flex items-center gap-[12px] rounded-[16px] border px-[14px] py-[12px]"
            style={{
              backgroundColor: isDark ? '#242426' : '#F6F6F9',
              borderColor: 'rgba(40, 205, 65, 0.24)',
            }}
          >
            <div
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[18px] font-bold"
              style={{
                backgroundColor: 'rgba(40, 205, 65, 0.16)',
                color: GREEN,
              }}
            >
              {avatarInitial}
            </div>

            <div className="min-w-0 flex-1">
              <div className="truncate text-[16px] font-semibold" style={{ color: colors.text }}>
                {displayName}
              </div>
              <div className="flex items-center gap-[4px] text-[12.5px]" style={{ color: colors.secondary }}>
                <span className="truncate">@{cleanUsername}</span>
                <ShieldCheck size={13} color={GREEN} className="shrink-0" />
              </div>
            </div>

            <Cloud size={20} color={GREEN} className="shrink-0" />
          </div>

          <div className="flex items-center gap-[7px] px-[4px]">
            <ShieldCheck size={14} color={GREEN} />
            <span className="text-[12px] font-medium" style={{ color: colors.secondary }}>
              {t.deviceVerified}
            </span>
          </div>

          {/* Password Verification Input (when account has password protection) */}
          {requiresPassword && (
            <div
              className="flex min-h-[48px] items-center gap-[10px] rounded-[14px] border px-[14px]"
              style={{
                backgroundColor: isDark ? '#242426' : '#F6F6F9',
                borderColor: colors.border,
              }}
            >
              <Lock size={16} color={colors.secondary} className="shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  setErrorMessage(null);
                }}
                placeholder={t.verifyPasswordLabel}
                autoComplete="current-password"
                className="w-full bg-transparent py-[10px] text-[15px] outline-none"
                style={{ color: colors.text }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
                className="opacity-60 hover:opacity-100"
              >
                {showPassword ? (
                  <EyeOff size={16} color={colors.secondary} />
                ) : (
                  <Eye size={16} color={colors.secondary} />
                )}
              </button>
            </div>
          )}

          {/* Unlock with Password */}
          <button
            type="submit"
            disabled={isPasskeyProcessing || isAuthenticating || (requiresPassword && !passwordInput.trim())}
            className="flex h-[52px] w-full items-center justify-center gap-[8px] rounded-[14px] text-[16px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
            style={{
              backgroundColor: GREEN,
              boxShadow: '0 6px 18px rgba(40, 205, 65, 0.28)',
            }}
          >
            {isAuthenticating ? (
              <Loader2 size={19} className="animate-spin" />
            ) : (
              <>
                <span>{t.continueAs}</span>
                <ArrowRight size={17} strokeWidth={2.4} />
              </>
            )}
          </button>

          {/* Passkey / Face ID Button */}
          <button
            type="button"
            disabled={isPasskeyProcessing || isAuthenticating}
            onClick={() => void handlePasskey()}
            className="flex h-[50px] w-full items-center justify-center gap-[10px] rounded-[14px] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
            style={{
              background: 'linear-gradient(135deg, #1E90FF 0%, #2C6AE6 100%)',
              boxShadow: '0 6px 18px rgba(30, 120, 240, 0.28)',
            }}
          >
            {isPasskeyProcessing ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <>
                <Fingerprint size={18} />
                <span>{hasPasskey ? t.unlockFaceId : t.enableFaceId}</span>
              </>
            )}
          </button>

          {errorMessage && (
            <div className="flex items-center gap-[6px] px-[4px] text-[12.5px] font-medium text-[#FF3B30]">
              <AlertCircle size={14} className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </form>

        {/* Switch Account / Create New Account */}
        <button
          type="button"
          onClick={onSwitchAccount}
          className="mt-[20px] flex items-center gap-[6px] rounded-full px-[14px] py-[8px] text-[13.5px] font-medium transition-opacity hover:opacity-80 active:opacity-60"
          style={{ color: colors.secondary }}
        >
          <UserPlus size={15} />
          <span>{t.useAnotherAccount}</span>
        </button>
      </div>
    </div>
  );
}
