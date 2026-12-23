import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { copy, GREEN, IOS_RED } from '../copy';
import type { CloudKitConfig, Language, ThemeColors } from '../types';
import {
  checkUsernameStatus,
  isBannedUsername,
  validateUsernameFormat,
} from '../services/cloudkit';
import { getAssetUrl } from '../utils/platform';

type Props = {
  currentUsername: string;
  language: Language;
  cloudKitConfig: CloudKitConfig;
  colors: ThemeColors;
  isDark: boolean;
  onRename: (newUsername: string) => Promise<void> | void;
};

export function UsernameModerationView({
  currentUsername,
  language,
  cloudKitConfig,
  colors,
  isDark,
  onRename,
}: Props) {
  const t = copy[language];
  const [newUsername, setNewUsername] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const cleanNew = newUsername;
  const formatCheck = validateUsernameFormat(newUsername);
  const isSyntaxValid =
    formatCheck.valid &&
    newUsername !== currentUsername;
  const canSubmit = isSyntaxValid && available === true && !isChecking && !isSaving;

  useEffect(() => {
    if (!newUsername) {
      setIsChecking(false);
      setAvailable(null);
      setErrorMessage(null);
      return;
    }

    const validation = validateUsernameFormat(newUsername);
    if (!validation.valid) {
      setIsChecking(false);
      setAvailable(false);
      setErrorMessage(
        validation.status === 'reserved'
          ? language === 'ro'
            ? 'Acest nume de utilizator este rezervat sau nepermis.'
            : 'This username is reserved or not allowed.'
          : language === 'ro'
            ? 'Folosește 3-20 caractere: doar a-z, 0-9, _ și ., fără spații.'
            : 'Use 3-20 characters: only a-z, 0-9, _, and ., with no spaces.'
      );
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    setIsChecking(true);
    const timer = window.setTimeout(async () => {
      activeController = new AbortController();
      try {
        const res = await checkUsernameStatus(cloudKitConfig, newUsername, {
          signal: activeController.signal,
        });
        if (cancelled) return;
        setIsChecking(false);
        switch (res.status) {
          case 'available':
          case 'ownedByCurrent':
            setAvailable(true);
            setErrorMessage(null);
            break;
          case 'reserved':
            setAvailable(false);
            setErrorMessage(
              language === 'ro'
                ? 'Acest nume de utilizator este rezervat sau nepermis.'
                : 'This username is reserved or not allowed.'
            );
            break;
          case 'takenByOther':
            setAvailable(false);
            setErrorMessage(
              language === 'ro'
                ? 'Acest nume de utilizator este deja folosit.'
                : 'This username is already taken.'
            );
            break;
          case 'error':
            setAvailable(false);
            setErrorMessage(
              language === 'ro'
                ? 'Nu am putut verifica disponibilitatea în CloudKit. Încearcă din nou.'
                : 'Could not verify availability in CloudKit. Please try again.'
            );
            break;
          case 'invalid':
            setAvailable(false);
            setErrorMessage(
              language === 'ro'
                ? 'Folosește 3-20 caractere: doar a-z, 0-9, _ și ., fără spații.'
                : 'Use 3-20 characters: only a-z, 0-9, _, and ., with no spaces.'
            );
            break;
        }
      } catch {
        if (cancelled || activeController?.signal.aborted) return;
        setIsChecking(false);
        setAvailable(false);
        setErrorMessage(
          language === 'ro'
            ? 'Nu am putut verifica disponibilitatea în CloudKit. Încearcă din nou.'
            : 'Could not verify availability in CloudKit. Please try again.'
        );
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      activeController?.abort();
    };
  }, [newUsername, cloudKitConfig, language]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBannedUsername(newUsername)) {
      setAvailable(false);
      setErrorMessage(
        language === 'ro'
          ? 'Acest nume de utilizator este rezervat sau nepermis.'
          : 'This username is reserved or not allowed.'
      );
      return;
    }
    if (!isSyntaxValid) {
      setErrorMessage(
        language === 'ro'
          ? 'Folosește 3-20 caractere: doar a-z, 0-9, _ și ., fără spații.'
          : 'Use 3-20 characters: only a-z, 0-9, _, and ., with no spaces.'
      );
      return;
    }
    if (available !== true) {
      return;
    }
    setIsSaving(true);
    try {
      await onRename(cleanNew);
    } finally {
      setIsSaving(false);
    }
  };

  const iconColor = isDark ? '#8E8E93' : '#9A9AA0';
  const placeholderClass = isDark ? 'placeholder-[#636366]' : 'placeholder-[#B2B2B7]';

  return (
    <div
      className="flex min-h-full flex-col justify-center px-[22px] py-[32px]"
      style={{
        backgroundColor: isDark ? colors.bg : '#F5F5F7',
        color: colors.text,
        backgroundImage: `radial-gradient(circle at 50% 0%, ${
          isDark ? 'rgba(255, 59, 48, 0.14)' : 'rgba(255, 59, 48, 0.07)'
        }, transparent 55%)`,
      }}
    >
      <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-[392px] flex-col items-center">
        <div className="relative flex items-center justify-center">
          <img
            src={getAssetUrl('assets/blob-logo.png')}
            alt="Blob"
            className="h-[74px] w-[74px] rounded-[18px] object-contain shadow-[0_10px_24px_rgba(0,0,0,0.14)]"
          />
          <div
            className="absolute -right-2 -bottom-2 flex h-[28px] w-[28px] items-center justify-center rounded-full border-2 shadow-md"
            style={{
              backgroundColor: IOS_RED,
              borderColor: isDark ? '#1C1C1E' : '#FFFFFF',
            }}
          >
            <ShieldAlert size={14} color="#FFFFFF" />
          </div>
        </div>

        <h1
          className="mt-[18px] text-center text-[25px] leading-[1.18] font-bold tracking-[-0.4px]"
          style={{ color: colors.text }}
        >
          {language === 'ro' ? 'Actualizează numele de utilizator' : 'Update Username'}
        </h1>

        <p
          className="mt-[8px] max-w-[330px] text-center text-[14px] leading-[1.42]"
          style={{ color: colors.secondary }}
        >
          {language === 'ro'
            ? `Numele actual @${currentUsername} nu este permis. Alege unul nou.`
            : `Your current username @${currentUsername} is not allowed. Choose a new one.`}
        </p>

        <div
          className="mt-[22px] flex w-full flex-col gap-[14px] rounded-[22px] border p-[18px]"
          style={{
            backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
            borderColor: canSubmit ? 'rgba(40, 205, 65, 0.55)' : colors.border,
            boxShadow: '0 8px 28px rgba(0, 0, 0, 0.06)',
          }}
        >
          {/* Current Blocked Username Row */}
          <div
            className="flex items-center justify-between rounded-[12px] border px-[12px] py-[10px]"
            style={{
              backgroundColor: isDark ? 'rgba(255,59,48,0.08)' : 'rgba(255,59,48,0.06)',
              borderColor: 'rgba(255,59,48,0.24)',
            }}
          >
            <span className="text-[12px] font-medium" style={{ color: colors.secondary }}>
              {language === 'ro' ? 'Actual' : 'Current'}
            </span>
            <span className="text-[13px] font-semibold line-through" style={{ color: IOS_RED }}>
              @{currentUsername}
            </span>
          </div>

          {/* New Username Input Row */}
          <div
            className="flex min-h-[50px] items-center gap-[12px] rounded-[14px] border px-[14px]"
            style={{
              backgroundColor: isDark ? '#242426' : '#F6F6F9',
              borderColor:
                available === false
                  ? 'rgba(255, 59, 48, 0.65)'
                  : canSubmit
                    ? 'rgba(40, 205, 65, 0.65)'
                    : colors.border,
            }}
          >
            <span
              className="w-[16px] text-center text-[17px] font-semibold"
              style={{
                color:
                  available === false
                    ? IOS_RED
                    : isSyntaxValid && available === true
                      ? GREEN
                      : iconColor,
              }}
            >
              @
            </span>
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder={t.usernamePlaceholder}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              maxLength={24}
              className={`w-full bg-transparent py-[11px] text-[15.5px] ${placeholderClass} outline-none`}
              style={{ color: colors.text }}
            />
            {isChecking ? (
              <Loader2 size={17} color={iconColor} className="shrink-0 animate-spin" />
            ) : (
              <>
                {newUsername.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewUsername('');
                      setAvailable(null);
                      setErrorMessage(null);
                    }}
                    aria-label="Clear username"
                    className="opacity-55 hover:opacity-90"
                  >
                    <XCircle size={17} color={iconColor} />
                  </button>
                )}
                {isSyntaxValid && available === true && (
                  <CheckCircle2 size={18} color={GREEN} className="shrink-0" />
                )}
                {available === false && (
                  <AlertTriangle size={18} color={IOS_RED} className="shrink-0" />
                )}
              </>
            )}
          </div>

          {errorMessage && (
            <p className="px-[4px] text-[12.5px] leading-[1.35] font-medium" style={{ color: IOS_RED }}>
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="flex h-[52px] w-full items-center justify-center gap-[8px] rounded-[14px] text-[16px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-45"
            style={{
              backgroundColor: GREEN,
              boxShadow: canSubmit ? '0 6px 18px rgba(40, 205, 65, 0.28)' : 'none',
            }}
          >
            {isSaving ? (
              <Loader2 size={19} className="animate-spin" />
            ) : (
              <>
                <span>{language === 'ro' ? 'Salvează numele' : 'Save username'}</span>
                <ArrowRight size={17} strokeWidth={2.4} />
              </>
            )}
          </button>

          <p className="text-center text-[11.5px]" style={{ color: colors.secondary }}>
            {language === 'ro'
              ? 'Folosește doar a-z, 0-9, _ și . (3–20 caractere).'
              : 'Use only a-z, 0-9, _, and . (3–20 characters).'}
          </p>
        </div>
      </form>
    </div>
  );
}
