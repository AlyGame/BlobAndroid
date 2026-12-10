import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Globe,
  MapPin,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { copy, GREEN, IOS_BLUE } from '../copy';
import type {
  CloudKitConfig,
  CloudSyncState,
  Language,
  NotificationSettings,
  Report,
  ThemeColors,
} from '../types';
import { FlagRO, FlagUK, LeafFilledIcon, StarCircleIcon } from './BlobIcons';

export type ActiveSheet =
  | null
  | 'cloudkit'
  | 'notifications'
  | 'help'
  | 'points'
  | 'zones'
  | 'trend';

type Props = {
  sheet: ActiveSheet;
  onClose: () => void;
  language: Language;
  onToggleLanguage: () => void;
  colors: ThemeColors;
  isDark: boolean;
  reports: Report[];
  notifications: NotificationSettings;
  onUpdateNotifications: (next: NotificationSettings) => void;
  cloudKitConfig: CloudKitConfig;
  syncState: CloudSyncState;
  onSaveCloudKit: (cfg: CloudKitConfig) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onDeleteReport: (id: string) => void;
  onViewReportOnMap: (id: string) => void;
  onDeleteAccount?: () => void;
};

export function CloudKitAndDetailSheets({
  sheet,
  onClose,
  language,
  onToggleLanguage,
  colors,
  isDark,
  reports,
  notifications,
  onUpdateNotifications,
  cloudKitConfig,
  syncState,
  onSaveCloudKit,
  onSyncNow,
  onDeleteReport,
  onViewReportOnMap,
  onDeleteAccount,
}: Props) {
  const [containerId, setContainerId] = useState(cloudKitConfig.containerIdentifier);
  const [apiToken, setApiToken] = useState(cloudKitConfig.apiToken);
  const [env, setEnv] = useState<'development' | 'production'>(cloudKitConfig.environment);
  const [testing, setTesting] = useState(false);

  if (!sheet) return null;
  const t = copy[language];

  const handleSaveCK = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    try {
      await onSaveCloudKit({
        enabled: Boolean(containerId.trim() && apiToken.trim()),
        containerIdentifier: containerId.trim(),
        apiToken: apiToken.trim(),
        environment: env,
        lastSyncedAt: Date.now(),
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="sheet-enter max-h-[86dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[28px] px-[22px] pt-[12px] pb-[34px] shadow-2xl"
        style={{
          backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
          color: colors.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-[10px] h-[5px] w-[40px] rounded-full bg-[#999999]/50" />

        <div className="mb-[14px] flex items-center justify-between">
          <h2 className="text-[20px] font-bold tracking-[-0.3px]" style={{ color: colors.text }}>
            {sheet === 'cloudkit' && t.cloudkitTitle}
            {sheet === 'notifications' && t.notifications}
            {sheet === 'help' && t.help}
            {sheet === 'points' && t.pointsTitle}
            {sheet === 'zones' && t.scannedZonesTitle}
            {sheet === 'trend' && t.monthlyEvolution}
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-[32px] w-[32px] items-center justify-center rounded-full bg-black/[0.06] dark:bg-white/[0.1]"
          >
            <X size={17} style={{ color: colors.secondary }} />
          </button>
        </div>

        {/* CloudKit & Privacy Sheet */}
        {sheet === 'cloudkit' && (
          <div className="flex flex-col gap-[14px]">
            <p className="text-[13.5px] leading-relaxed" style={{ color: colors.secondary }}>
              {t.privacyDesc}
            </p>

            <div
              className="flex items-center gap-[10px] rounded-[16px] px-[14px] py-[12px]"
              style={{
                backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
              }}
            >
              <Cloud
                size={20}
                color={cloudKitConfig.enabled && syncState !== 'error' ? GREEN : IOS_BLUE}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold" style={{ color: colors.text }}>
                  {cloudKitConfig.enabled && syncState !== 'error'
                    ? t.cloudkitConnected
                    : t.cloudkitLocalOnly}
                </div>
                <div className="truncate text-[12px]" style={{ color: colors.secondary }}>
                  {cloudKitConfig.enabled
                    ? cloudKitConfig.containerIdentifier
                    : 'Offline-first local storage'}
                </div>
              </div>
              {cloudKitConfig.enabled && (
                <button
                  type="button"
                  onClick={() => void onSyncNow()}
                  className="flex h-[34px] items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold text-white"
                  style={{ backgroundColor: GREEN }}
                >
                  <RefreshCw size={13} className={syncState === 'connecting' ? 'animate-spin' : ''} />
                  <span>{t.cloudkitSyncNow}</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSaveCK} className="flex flex-col gap-[10px]">
              <div className="text-[12px] font-semibold uppercase tracking-[0.5px]" style={{ color: colors.secondary }}>
                {t.cloudkitConfigure}
              </div>

              <input
                type="text"
                value={containerId}
                onChange={(e) => setContainerId(e.target.value)}
                placeholder="iCloud.com.example.blob"
                className="h-[46px] rounded-[14px] px-[14px] text-[14.5px] outline-none"
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
                  color: colors.text,
                }}
              />

              <input
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder="CloudKit JS API Token"
                className="h-[46px] rounded-[14px] px-[14px] text-[14.5px] outline-none"
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
                  color: colors.text,
                }}
              />

              <div className="flex gap-[8px]">
                {(['development', 'production'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setEnv(item)}
                    className="flex-1 rounded-[12px] py-[10px] text-[13.5px] font-semibold capitalize transition-colors"
                    style={{
                      backgroundColor:
                        env === item
                          ? 'rgba(40, 205, 65, 0.16)'
                          : isDark
                            ? 'rgba(255,255,255,0.06)'
                            : '#F4F4F6',
                      color: env === item ? GREEN : colors.secondary,
                    }}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={testing}
                className="mt-[4px] flex h-[48px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white transition-transform active:scale-[0.98]"
                style={{ backgroundColor: GREEN }}
              >
                <CheckCircle2 size={17} />
                <span>
                  {testing
                    ? language === 'ro'
                      ? 'Se conectează...'
                      : 'Connecting...'
                    : language === 'ro'
                      ? 'Salvează configurația CloudKit'
                      : 'Save CloudKit config'}
                </span>
              </button>
            </form>

            {onDeleteAccount && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDeleteAccount();
                }}
                className="mt-[6px] flex h-[46px] w-full items-center justify-center gap-2 rounded-[14px] text-[14.5px] font-semibold text-[#FF3B30]"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255, 59, 48, 0.14)'
                    : 'rgba(255, 59, 48, 0.08)',
                }}
              >
                <Trash2 size={16} />
                <span>{t.delete}</span>
              </button>
            )}
          </div>
        )}

        {/* Notifications Sheet */}
        {sheet === 'notifications' && (
          <div className="flex flex-col gap-[10px]">
            {(
              [
                ['weeklySummary', t.weeklySummary],
                ['nearbyAlerts', t.nearbyAlerts],
                ['scanReminders', t.scanReminders],
              ] as const
            ).map(([key, label]) => {
              const checked = notifications[key];
              return (
                <div
                  key={key}
                  className="flex min-h-[58px] items-center justify-between gap-[12px] rounded-[16px] px-[14px]"
                  style={{
                    backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
                  }}
                >
                  <span className="text-[14.5px] font-medium" style={{ color: colors.text }}>
                    {label}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() =>
                      onUpdateNotifications({ ...notifications, [key]: !checked })
                    }
                    className="relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors"
                    style={{
                      backgroundColor: checked ? GREEN : isDark ? '#3A3A3C' : '#D1D1D6',
                    }}
                  >
                    <span
                      className="absolute top-[3px] left-[3px] h-[24px] w-[24px] rounded-full bg-white shadow transition-transform"
                      style={{
                        transform: checked ? 'translateX(20px)' : 'translateX(0)',
                      }}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Help Sheet */}
        {sheet === 'help' && (
          <div className="flex flex-col gap-[14px]">
            <p className="text-[14.5px] leading-relaxed" style={{ color: colors.secondary }}>
              {t.helpDesc}
            </p>

            <button
              type="button"
              onClick={onToggleLanguage}
              className="flex min-h-[54px] w-full items-center gap-[12px] rounded-[16px] px-[14px]"
              style={{
                backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
              }}
            >
              <Globe size={18} color={IOS_BLUE} />
              <span className="flex-1 text-left text-[15px] font-medium" style={{ color: colors.text }}>
                {t.language}
              </span>
              <span className="flex items-center gap-2 text-[14.5px] font-semibold" style={{ color: GREEN }}>
                {language === 'ro' ? <FlagRO size={16} /> : <FlagUK size={16} />}
                {t.languageName}
              </span>
            </button>

            <div
              className="rounded-[16px] px-[14px] py-[12px] text-[13px]"
              style={{
                backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
                color: colors.secondary,
              }}
            >
              Blob · Cross-platform iOS & Android Web App · CloudKit JS Ready
            </div>
          </div>
        )}

        {/* Points Sheet */}
        {sheet === 'points' && (
          <div className="flex flex-col items-center gap-[12px] py-[8px] text-center">
            <StarCircleIcon size={54} bgColor={GREEN} />
            <div className="tabular-nums text-[36px] font-bold" style={{ color: colors.text }}>
              {reports.length * 10} {t.points}
            </div>
            <p className="max-w-[280px] text-[14px]" style={{ color: colors.secondary }}>
              {t.pointsDesc}
            </p>
          </div>
        )}

        {/* Scanned Zones List Sheet */}
        {sheet === 'zones' && (
          <div className="flex flex-col gap-[10px]">
            {reports.length === 0 ? (
              <p className="py-[18px] text-center text-[14.5px]" style={{ color: colors.secondary }}>
                {t.noScans}
              </p>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center gap-[12px] rounded-[16px] p-[12px]"
                  style={{
                    backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
                  }}
                >
                  <div
                    className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px]"
                    style={{ backgroundColor: 'rgba(40, 205, 65, 0.14)' }}
                  >
                    <LeafFilledIcon size={18} color={GREEN} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-semibold" style={{ color: colors.text }}>
                      {r.title}
                    </div>
                    <div className="truncate text-[12px]" style={{ color: colors.secondary }}>
                      {r.date} · {r.place}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewReportOnMap(r.id);
                    }}
                    className="flex h-[34px] items-center gap-1 rounded-full bg-white px-2.5 text-[12px] font-semibold shadow-sm dark:bg-[#2C2C2E]"
                    style={{ color: GREEN }}
                  >
                    <MapPin size={13} />
                    <span>{t.viewOnMap}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteReport(r.id)}
                    aria-label={t.deleteReport}
                    className="flex h-[34px] w-[34px] items-center justify-center rounded-full text-[#FF3B30]"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* Monthly Trend Sheet */}
        {sheet === 'trend' && (() => {
          const now = new Date();
          const months = Array.from({ length: 5 }, (_, idx) => {
            const d = new Date(now.getFullYear(), now.getMonth() - (4 - idx), 1);
            const label = d
              .toLocaleDateString(language === 'ro' ? 'ro-RO' : 'en-US', { month: 'short' })
              .replace('.', '');
            const count = reports.filter((r) => {
              const rd = new Date(r.timestamp);
              return rd.getFullYear() === d.getFullYear() && rd.getMonth() === d.getMonth();
            }).length;
            return {
              key: `${d.getFullYear()}-${d.getMonth()}`,
              label: label.charAt(0).toUpperCase() + label.slice(1),
              count,
              isCurrent: idx === 4,
            };
          });
          const currentMonthCount = months[4]?.count ?? 0;

          return (
            <div className="flex flex-col gap-[14px]">
              <div
                className="flex items-end justify-between gap-[8px] rounded-[18px] px-[16px] pt-[20px] pb-[14px]"
                style={{
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F4F6',
                }}
              >
                {months.map((m) => {
                  const heightPx = Math.max(12, Math.min(88, 12 + m.count * 22));
                  return (
                    <div key={m.key} className="flex flex-1 flex-col items-center gap-[6px]">
                      <span
                        className="tabular-nums text-[12px] font-semibold"
                        style={{ color: m.count > 0 ? GREEN : colors.secondary }}
                      >
                        {m.count}
                      </span>
                      <div
                        className="w-[26px] rounded-t-[8px] transition-all duration-500"
                        style={{
                          height: `${heightPx}px`,
                          backgroundColor: m.isCurrent
                            ? GREEN
                            : m.count > 0
                              ? 'rgba(40, 205, 65, 0.45)'
                              : isDark
                                ? '#3A3A3C'
                                : '#D4D4D8',
                        }}
                      />
                      <span className="text-[11.5px]" style={{ color: colors.secondary }}>
                        {m.label}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="text-center text-[13.5px]" style={{ color: colors.secondary }}>
                {language === 'ro'
                  ? `Ai înregistrat ${currentMonthCount} ${currentMonthCount === 1 ? 'scanare' : 'scanări'} în această lună (${reports.length} în total).`
                  : `You recorded ${currentMonthCount} ${currentMonthCount === 1 ? 'scan' : 'scans'} this month (${reports.length} total).`}
              </p>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
