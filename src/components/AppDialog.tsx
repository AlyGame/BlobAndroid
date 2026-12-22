import React from 'react';
import { Button, Dialog } from 'glisse';
import type { DialogConfig, ThemeColors } from '../types';
import { GREEN } from '../copy';
import { useModalOverlay } from '../utils/modalOverlay';

type Props = {
  dialog: DialogConfig | null;
  onClose: () => void;
  colors: ThemeColors;
  isDark: boolean;
};

export function AppDialog({ dialog, onClose }: Props) {
  useModalOverlay(Boolean(dialog));
  return (
    <Dialog
      open={Boolean(dialog)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={dialog?.title}
      description={dialog?.message}
      actions={
        dialog ? (
          <>
            {dialog.actions.map((action, index) => {
              const isDestructive = action.variant === 'destructive';
              const isPrimary = action.variant === 'primary';
              return (
                <Button
                  key={`${action.label}-${index}`}
                  type="button"
                  variant={isPrimary ? 'filled' : 'glass'}
                  destructive={isDestructive}
                  tint={isPrimary ? GREEN : undefined}
                  onClick={() => {
                    onClose();
                    action.onPress?.();
                  }}
                >
                  {action.label}
                </Button>
              );
            })}
          </>
        ) : undefined
      }
    />
  );
}
