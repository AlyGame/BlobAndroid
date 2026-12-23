import React from 'react';
import { CloudOff, RefreshCw, Building2 } from 'lucide-react';
import type { Language, ThemeColors } from '../types';
import { GREEN } from '../copy';
import { getAssetUrl, isNativeCapacitor } from '../utils/platform';

type Props = {
  language: Language;
  colors: ThemeColors;
  connecting: boolean;
  configured: boolean;
  onRetry: () => void;
  onOpenPortal?: () => void;
};

export function CloudKitRequiredView({
  language,
  colors,
  connecting,
  configured,
  onRetry,
  onOpenPortal,
}: Props) {
  const isRo = language === 'ro';
  const showDesktopPortalLink = !isNativeCapacitor() && Boolean(onOpenPortal);

  if (connecting) {
    return (
      <div
        className="flex min-h-full w-full flex-col items-center justify-center px-6 py-10 text-center"
        style={{ backgroundColor: colors.bg, color: colors.text }}
      >
        <img
          src={getAssetUrl('assets/blob-logo.png')}
          alt="Blob"
          className="h-16 w-16 rounded-[18px] object-contain opacity-90"
        />
        <RefreshCw
          size={30}
          className="mt-7 animate-spin"
          style={{ color: GREEN }}
        />
        <h1 className="mt-5 text-[21px] font-bold">
          {isRo ? 'Se verifică CloudKit...' : 'Checking CloudKit connection...'}
        </h1>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-full w-full flex-col items-center justify-center px-6 py-10 text-center"
      style={{ backgroundColor: colors.bg, color: colors.text }}
    >
      <img
        src={getAssetUrl('assets/blob-logo.png')}
        alt="Blob"
        className="h-16 w-16 rounded-[18px] object-contain opacity-90"
      />

      <div
        className="mt-6 flex h-14 w-14 items-center justify-center rounded-full"
        style={{
          backgroundColor: 'rgba(255, 69, 58, 0.14)',
          color: '#FF453A',
        }}
      >
        <CloudOff size={28} strokeWidth={2} />
      </div>

      <h1 className="mt-5 text-[24px] leading-[1.2] font-bold tracking-[-0.4px]">
        {isRo ? 'Conexiunea CloudKit este necesară' : 'CloudKit connection required'}
      </h1>

      <p
        className="mt-3 max-w-[340px] text-[14.5px] leading-[1.5]"
        style={{ color: colors.secondary }}
      >
        {!configured
          ? isRo
            ? 'Blob nu poate funcționa fără un container Apple CloudKit conectat. Configurează conexiunea CloudKit și încearcă din nou.'
            : 'Blob cannot operate without a connected Apple CloudKit container. Configure the CloudKit connection and try again.'
          : isRo
            ? 'Conexiunea la Apple CloudKit este întreruptă momentan. Verifică internetul și contul iCloud, apoi reîncearcă.'
            : 'The connection to Apple CloudKit is currently unavailable. Check your internet connection and iCloud status, then retry.'}
      </p>

      <button
        type="button"
        onClick={onRetry}
        disabled={connecting}
        className="mt-7 flex h-[52px] w-full max-w-[290px] items-center justify-center gap-2 rounded-full text-[16px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
        style={{
          backgroundColor: GREEN,
          boxShadow: '0 8px 22px rgba(40, 205, 65, 0.24)',
        }}
      >
        <RefreshCw size={18} className={connecting ? 'animate-spin' : ''} />
        <span>
          {connecting
            ? isRo
              ? 'Se verifică conexiunea...'
              : 'Checking connection...'
            : isRo
              ? 'Reîncearcă conexiunea'
              : 'Retry connection'}
        </span>
      </button>

      {showDesktopPortalLink && (
        <button
          type="button"
          onClick={onOpenPortal}
          className="mt-4 hidden items-center gap-1.5 text-[13.5px] font-medium opacity-75 transition-opacity hover:opacity-100 md:inline-flex"
          style={{ color: colors.secondary }}
        >
          <Building2 size={15} />
          <span>{isRo ? 'Portal Admin (configurare CloudKit)' : 'Admin Portal (configure CloudKit)'}</span>
        </button>
      )}
    </div>
  );
}
