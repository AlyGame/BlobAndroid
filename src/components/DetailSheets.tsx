import React from 'react';
import {
  Camera,
  Check,
  Globe,
  HardDrive,
  MapPin,
  Moon,
  Sun,
  Trash2,
} from 'lucide-react';
import { Button, Sheet, Switch } from 'glisse';
import { copy, GREEN, IOS_BLUE } from '../copy';
import { useModalOverlay } from '../utils/modalOverlay';
import type {
  Appearance,
  Language,
  NotificationSettings,
  Report,
  ThemeColors,
} from '../types';
import {
  ContrastHalfIcon,
  FlagRO,
  FlagUK,
  LeafFilledIcon,
  PinDiscIcon,
  StarCircleIcon,
  ViewfinderIcon,
} from './BlobIcons';

export type ActiveSheet =
  | null
  | 'appearance'
  | 'notifications'
  | 'privacy'
  | 'help'
  | 'points'
  | 'zones'
  | 'trend';

type Props = {
  sheet: ActiveSheet;
  onClose: () => void;
  language: Language;
  onToggleLanguage: () => void;
  appearance: Appearance;
  onSelectAppearance: (next: Appearance) => void;
  colors: ThemeColors;
  isDark: boolean;
  reports: Report[];
  availablePoints: number;
  notifications: NotificationSettings;
  onUpdateNotifications: (next: NotificationSettings) => void;
  onDeleteReport: (id: string) => void;
  onViewReportOnMap: (id: string) => void;
  onDeleteAccount?: () => void;
};

export function DetailSheets({
  sheet,
  onClose,
  language,
  onToggleLanguage,
  appearance,
  onSelectAppearance,
  colors,
  isDark,
  reports,
  availablePoints,
  notifications,
  onUpdateNotifications,
  onDeleteReport,
  onViewReportOnMap,
  onDeleteAccount,
}: Props) {
  useModalOverlay(Boolean(sheet));
  const t = copy[language];

  const cardBg = isDark ? '#2C2C2E' : '#FFFFFF';
  const cardShadow = isDark
    ? '0 2px 10px rgba(0, 0, 0, 0.24)'
    : '0 2px 12px rgba(0, 0, 0, 0.045)';
  const iconBg = isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC';

  const title =
    sheet === 'appearance'
      ? t.appearance
      : sheet === 'notifications'
        ? t.notifications
        : sheet === 'privacy'
          ? t.privacyTab
          : sheet === 'help'
            ? t.help
            : sheet === 'points'
              ? t.pointsTitle
              : sheet === 'zones'
                ? t.scannedZonesTitle
                : sheet === 'trend'
                  ? t.monthlyEvolution
                  : '';

  return (
    <Sheet
      open={Boolean(sheet)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      handle
      closeButton
      title={title}
    >
      {/* Appearance Rising Card */}
      {sheet === 'appearance' && (
        <div className="flex flex-col gap-[12px] pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
          <div
            className="overflow-hidden rounded-[20px]"
            style={{ backgroundColor: cardBg, boxShadow: cardShadow }}
          >
            {(
              [
                {
                  id: 'automatic' as Appearance,
                  label: t.automatic,
                  icon: <ContrastHalfIcon size={18} color={GREEN} />,
                },
                {
                  id: 'light' as Appearance,
                  label: t.light,
                  icon: <Sun size={18} color={GREEN} />,
                },
                {
                  id: 'dark' as Appearance,
                  label: t.dark,
                  icon: <Moon size={18} color={GREEN} />,
                },
              ] as const
            ).map((option, idx) => {
              const selected = appearance === option.id;
              return (
                <React.Fragment key={option.id}>
                  {idx > 0 && (
                    <div className="ml-[58px] h-[0.5px]" style={{ backgroundColor: colors.border }} />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectAppearance(option.id)}
                    className="flex min-h-[58px] w-full items-center gap-[12px] px-[14px] text-left transition-colors active:bg-black/[0.04]"
                  >
                    <div
                      className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[9px]"
                      style={{ backgroundColor: iconBg }}
                    >
                      {option.icon}
                    </div>
                    <span
                      className="flex-1 text-[15px] font-medium"
                      style={{ color: colors.text }}
                    >
                      {option.label}
                    </span>
                    {selected && <Check size={18} color={GREEN} strokeWidth={2.5} />}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Notifications Rising Card */}
      {sheet === 'notifications' && (
        <div className="flex flex-col gap-[10px] pb-[8px]">
          <div
            className="overflow-hidden rounded-[20px]"
            style={{ backgroundColor: cardBg, boxShadow: cardShadow }}
          >
            {(
              [
                ['weeklySummary', t.weeklySummary],
                ['nearbyAlerts', t.nearbyAlerts],
                ['scanReminders', t.scanReminders],
              ] as const
            ).map(([key, label], idx) => {
              const checked = notifications[key];
              return (
                <React.Fragment key={key}>
                  {idx > 0 && (
                    <div className="ml-[14px] h-[0.5px]" style={{ backgroundColor: colors.border }} />
                  )}
                  <div className="flex min-h-[58px] items-center justify-between gap-[12px] px-[14px]">
                    <span className="text-[14.5px] font-medium" style={{ color: colors.text }}>
                      {label}
                    </span>
                    <Switch
                      checked={checked}
                      aria-label={label}
                      onCheckedChange={(val) =>
                        onUpdateNotifications({ ...notifications, [key]: val })
                      }
                    />
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Privacy Rising Card */}
      {sheet === 'privacy' && (
        <div className="flex flex-col gap-[14px] pb-[8px]">
          <p className="text-[14px] leading-relaxed" style={{ color: colors.secondary }}>
            {t.privacyDesc}
          </p>

          <div
            className="overflow-hidden rounded-[20px]"
            style={{ backgroundColor: cardBg, boxShadow: cardShadow }}
          >
            <div className="flex items-start gap-[12px] px-[14px] py-[13px]">
              <div
                className="mt-[1px] flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[9px]"
                style={{ backgroundColor: iconBg }}
              >
                <HardDrive size={17} color={GREEN} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                  {t.privacyLocalTitle}
                </div>
                <div className="mt-[2px] text-[13px] leading-snug" style={{ color: colors.secondary }}>
                  {t.privacyLocalBody}
                </div>
              </div>
            </div>

            <div className="ml-[58px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            <div className="flex items-start gap-[12px] px-[14px] py-[13px]">
              <div
                className="mt-[1px] flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[9px]"
                style={{ backgroundColor: iconBg }}
              >
                <Camera size={17} color={GREEN} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                  {t.privacyCameraTitle}
                </div>
                <div className="mt-[2px] text-[13px] leading-snug" style={{ color: colors.secondary }}>
                  {t.privacyCameraBody}
                </div>
              </div>
            </div>

            <div className="ml-[58px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            <div className="flex items-start gap-[12px] px-[14px] py-[13px]">
              <div
                className="mt-[1px] flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[9px]"
                style={{ backgroundColor: iconBg }}
              >
                <MapPin size={17} color={GREEN} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                  {t.privacyLocationTitle}
                </div>
                <div className="mt-[2px] text-[13px] leading-snug" style={{ color: colors.secondary }}>
                  {t.privacyLocationBody}
                </div>
              </div>
            </div>
          </div>

          {onDeleteAccount && (
            <Button
              type="button"
              destructive
              size="lg"
              icon={<Trash2 size={16} />}
              className="mt-[2px] w-full !h-[48px]"
              onClick={() => {
                onClose();
                onDeleteAccount();
              }}
            >
              {t.delete}
            </Button>
          )}
        </div>
      )}

      {/* Help Rising Card */}
      {sheet === 'help' && (
        <div className="flex flex-col gap-[14px] pb-[8px]">
          <p className="text-[14px] leading-relaxed" style={{ color: colors.secondary }}>
            {t.helpDesc}
          </p>

          <div
            className="overflow-hidden rounded-[20px]"
            style={{ backgroundColor: cardBg, boxShadow: cardShadow }}
          >
            <div className="flex items-center gap-[12px] px-[14px] py-[12px]">
              <div
                className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[9px]"
                style={{ backgroundColor: iconBg }}
              >
                <ViewfinderIcon size={17} color={GREEN} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                  {t.helpStepScanTitle}
                </div>
                <div className="text-[12.5px]" style={{ color: colors.secondary }}>
                  {t.helpStepScanBody}
                </div>
              </div>
            </div>

            <div className="ml-[58px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            <div className="flex items-center gap-[12px] px-[14px] py-[12px]">
              <div
                className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[9px]"
                style={{ backgroundColor: iconBg }}
              >
                <PinDiscIcon size={17} color={GREEN} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                  {t.helpStepMapTitle}
                </div>
                <div className="text-[12.5px]" style={{ color: colors.secondary }}>
                  {t.helpStepMapBody}
                </div>
              </div>
            </div>

            <div className="ml-[58px] h-[0.5px]" style={{ backgroundColor: colors.border }} />

            <div className="flex items-center gap-[12px] px-[14px] py-[12px]">
              <div
                className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[9px]"
                style={{ backgroundColor: iconBg }}
              >
                <StarCircleIcon size={18} bgColor={GREEN} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                  {t.helpStepRewardsTitle}
                </div>
                <div className="text-[12.5px]" style={{ color: colors.secondary }}>
                  {t.helpStepRewardsBody}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLanguage}
            className="flex min-h-[56px] w-full items-center gap-[12px] rounded-[20px] px-[14px] transition-opacity active:opacity-80"
            style={{ backgroundColor: cardBg, boxShadow: cardShadow }}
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
        </div>
      )}

      {/* Points Rising Card */}
      {sheet === 'points' && (
        <div className="flex flex-col items-center gap-[12px] py-[8px] text-center">
          <StarCircleIcon size={54} bgColor={GREEN} />
          <div className="tabular-nums text-[36px] font-bold" style={{ color: colors.text }}>
            {availablePoints} {t.points}
          </div>
          <p className="max-w-[280px] text-[14px]" style={{ color: colors.secondary }}>
            {t.pointsDesc}
          </p>
          <div className="w-full flex flex-col gap-2 text-left">
            {reports.filter((report) => report.status !== 'archived').map((report) => (
              <div key={report.id} className="flex items-center justify-between rounded-xl px-3 py-2" style={{ backgroundColor: cardBg }}>
                <span className="text-[13px]" style={{ color: colors.text }}>{report.title}</span>
                <span className="text-[13px] font-semibold" style={{ color: GREEN }}>+{report.score >= 8 ? 4 : report.score >= 5 ? 7 : 10}</span>
              </div>
            ))}
          </div>
          <div className="w-full flex justify-end">
            <button type="button" className="rounded-xl px-3 py-2 text-[13px] font-semibold" style={{ backgroundColor: GREEN, color: '#fff' }} onClick={() => {
              const rows = reports.map((r) => ({ id:r.id, timestamp:new Date(r.timestamp).toISOString(), score:r.score, category:r.category, title:r.title, place:r.place, lat:r.lat, lng:r.lng, owner:r.ownerUsername }));
              const blob = new Blob([JSON.stringify({ version:1, exportedAt:new Date().toISOString(), reports:rows }, null, 2)], { type:'application/json' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a'); link.href = url; link.download = 'blob-points-history.json'; link.click();
              URL.revokeObjectURL(url);
            }}>{language === 'ro' ? 'Exportă istoricul' : 'Export history'}</button>
          </div>
        </div>
      )}

      {/* Scanned Zones List Rising Card */}
      {sheet === 'zones' && (
        <div className="flex flex-col gap-[10px] pb-[8px]">
          <button type="button" className="self-end rounded-xl px-3 py-2 text-[13px] font-semibold" style={{ backgroundColor: GREEN, color: '#fff' }} onClick={() => {
            const rows = reports.map((r) => ({ id:r.id, timestamp:new Date(r.timestamp).toISOString(), score:r.score, category:r.category, title:r.title, place:r.place, lat:r.lat, lng:r.lng, owner:r.ownerUsername }));
            const blob = new Blob([JSON.stringify({ version:1, exportedAt:new Date().toISOString(), reports:rows }, null, 2)], { type:'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a'); link.href = url; link.download = 'blob-dataset.json'; link.click();
            URL.revokeObjectURL(url);
          }}>{language === 'ro' ? 'Exportă datele' : 'Export data'}</button>
          {reports.length === 0 ? (
            <p className="py-[18px] text-center text-[14.5px]" style={{ color: colors.secondary }}>
              {t.noScans}
            </p>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-[12px] rounded-[20px] p-[12px]"
                style={{ backgroundColor: cardBg, boxShadow: cardShadow }}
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
                    {r.place && !/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(r.place.trim())
                      ? `${r.date} · ${r.place}`
                      : r.date}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  tint={GREEN}
                  icon={<MapPin size={13} />}
                  className="shrink-0 whitespace-nowrap"
                  onClick={() => {
                    onClose();
                    onViewReportOnMap(r.id);
                  }}
                >
                  {t.viewOnMap}
                </Button>
                <button
                  type="button"
                  onClick={() => onDeleteReport(r.id)}
                  aria-label={t.deleteReport}
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[#FF3B30]"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Monthly Trend Rising Card */}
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
          <div className="flex flex-col gap-[14px] pb-[8px]">
            <div
              className="flex items-end justify-between gap-[8px] rounded-[20px] px-[16px] pt-[20px] pb-[14px]"
              style={{ backgroundColor: cardBg, boxShadow: cardShadow }}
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
    </Sheet>
  );
}
