import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Cloud,
  Fingerprint,
  Loader2,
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
import { getAssetUrl } from '../utils/platform';

type Props = {
  name: string;
  username: string;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  onSuccess: () => void;
  onSwitchAccount: () => void;
};

export function LoginView({
  name,
  username,
  language,
  colors,
  isDark,
  onSuccess,
  onSwitchAccount,
}: Props) {
  const t = copy[language];
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isPasskeyProcessing, setIsPasskeyProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const cleanUsername = username.trim() || 'blob';
  const displayName = name.trim() || cleanUsername;
  const avatarInitial = displayName.charAt(0).toUpperCase() || 'B';
  const hasPasskey = isPasskeyRegistered(cleanUsername);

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

  const handleQuickSignIn = () => {
    setIsAuthenticating(true);
    setErrorMessage(null);
    window.setTimeout(() => {
      setIsAuthenticating(false);
      onSuccess();
    }, 150);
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
          </span>{' '}
          👋
        </p>

        {/* Glass Login Card */}
        <div
          className="mt-[28px] flex w-full flex-col gap-[16px] rounded-[24px] border p-[20px] backdrop-blur-xl"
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

          {/* Passkey / Face ID Button */}
          <button
            type="button"
            disabled={isPasskeyProcessing || isAuthenticating}
            onClick={() => void handlePasskey()}
            className="flex h-[52px] w-full items-center justify-center gap-[10px] rounded-[14px] text-[16px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
            style={{
              background: 'linear-gradient(135deg, #1E90FF 0%, #2C6AE6 100%)',
              boxShadow: '0 6px 18px rgba(30, 120, 240, 0.34)',
            }}
          >
            {isPasskeyProcessing ? (
              <Loader2 size={19} className="animate-spin" />
            ) : (
              <>
                <Fingerprint size={19} />
                <span>{hasPasskey ? t.unlockFaceId : t.enableFaceId}</span>
              </>
            )}
          </button>

          {/* Quick Continue as @username */}
          <button
            type="button"
            disabled={isPasskeyProcessing || isAuthenticating}
            onClick={handleQuickSignIn}
            className="flex h-[52px] w-full items-center justify-center gap-[8px] rounded-[14px] text-[16px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
            style={{
              backgroundColor: GREEN,
              boxShadow: '0 6px 18px rgba(40, 205, 65, 0.28)',
            }}
          >
            {isAuthenticating ? (
              <Loader2 size={19} className="animate-spin" />
            ) : (
              <>
                <span>
                  {t.continueAs} @{cleanUsername}
                </span>
                <ArrowRight size={17} strokeWidth={2.4} />
              </>
            )}
          </button>

          {errorMessage && (
            <div className="flex items-center gap-[6px] px-[4px] text-[12.5px] font-medium text-[#FF3B30]">
              <AlertCircle size={14} className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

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
