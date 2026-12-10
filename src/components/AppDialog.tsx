import React from 'react';
import type { DialogConfig, ThemeColors } from '../types';
import { GREEN } from '../copy';

type Props = {
  dialog: DialogConfig | null;
  onClose: () => void;
  colors: ThemeColors;
  isDark: boolean;
};

export function AppDialog({ dialog, onClose, colors, isDark }: Props) {
  if (!dialog) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-6 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="dialog-enter w-full max-w-[300px] overflow-hidden rounded-[22px] border shadow-2xl"
        style={{
          backgroundColor: isDark ? 'rgba(36, 36, 38, 0.96)' : 'rgba(255, 255, 255, 0.96)',
          borderColor: colors.border,
          color: colors.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-4 text-center">
          <h3 className="text-[17px] font-bold tracking-[-0.2px]" style={{ color: colors.text }}>
            {dialog.title}
          </h3>
          {dialog.message ? (
            <p className="mt-1.5 text-[13.5px] leading-snug" style={{ color: colors.secondary }}>
              {dialog.message}
            </p>
          ) : null}
        </div>
        <div
          className="flex flex-col divide-y border-t"
          style={{ borderColor: colors.border }}
        >
          {dialog.actions.map((action, index) => {
            const textColor =
              action.variant === 'destructive'
                ? '#FF3B30'
                : action.variant === 'cancel'
                  ? colors.secondary
                  : GREEN;

            return (
              <button
                key={`${action.label}-${index}`}
                type="button"
                onClick={() => {
                  onClose();
                  action.onPress?.();
                }}
                className="w-full py-3.5 text-[16px] transition-colors active:bg-black/[0.04]"
                style={{
                  color: textColor,
                  fontWeight: action.variant === 'cancel' ? 500 : 600,
                  borderColor: colors.border,
                }}
              >
                {action.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
