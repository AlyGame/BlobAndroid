import React, { useMemo, useState } from 'react';
import { Award, Bike, CheckCircle2, Coffee, Flame, Leaf, ShoppingBag, Sparkles, Ticket } from 'lucide-react';
import { Button, SegmentedControl, Sheet } from 'glisse';
import { copy, GREEN } from '../copy';
import type {
  Language,
  Reward,
  RewardCategory,
  RewardRedemption,
  ThemeColors,
} from '../types';
import { StarCircleIcon } from './BlobIcons';
import { useModalOverlay } from '../utils/modalOverlay';

type Props = {
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  availablePoints: number;
  earnedPoints: number;
  spentPoints: number;
  rewards: Reward[];
  redemptions: RewardRedemption[];
  onRedeem: (reward: Reward) => Promise<RewardRedemption>;
};

function CategoryIcon({ category, color }: { category: RewardCategory; color: string }) {
  switch (category) {
    case 'food':
      return <Coffee size={20} color={color} />;
    case 'mobility':
      return <Bike size={20} color={color} />;
    case 'shopping':
      return <ShoppingBag size={20} color={color} />;
    default:
      return <Leaf size={20} color={color} />;
  }
}

export function RewardsView({
  language,
  colors,
  isDark,
  availablePoints,
  earnedPoints,
  spentPoints,
  rewards,
  redemptions,
  onRedeem,
}: Props) {
  const t = copy[language];
  const [segment, setSegment] = useState<'available' | 'vouchers'>('available');
  const [selectedReward, setSelectedReward] = useState<Reward | null>(null);
  const [redeemState, setRedeemState] = useState<'confirm' | 'loading' | 'success'>('confirm');
  const [createdVoucher, setCreatedVoucher] = useState<RewardRedemption | null>(null);

  useModalOverlay(Boolean(selectedReward));

  const activeRewards = useMemo(
    () =>
      rewards.filter(
        (r) => r.active && (r.stockLimit === undefined || r.redemptionCount < r.stockLimit)
      ),
    [rewards]
  );

  const openConfirmSheet = (reward: Reward) => {
    setSelectedReward(reward);
    setRedeemState('confirm');
    setCreatedVoucher(null);
  };

  const handleConfirmRedeem = async () => {
    if (!selectedReward || availablePoints < selectedReward.pointsCost) return;
    setRedeemState('loading');
    try {
      const voucher = await onRedeem(selectedReward);
      setCreatedVoucher(voucher);
      setRedeemState('success');
    } catch {
      setRedeemState('confirm');
    }
  };

  const closeSheet = () => {
    setSelectedReward(null);
    setRedeemState('confirm');
    setCreatedVoucher(null);
  };

  return (
    <div
      className="tab-enter blob-scroll-pad flex flex-col gap-[20px] px-[20px]"
      style={{ paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))' }}
    >
      <h1
        className="text-[34px] leading-[1.15] font-bold tracking-[-0.8px]"
        style={{ color: colors.text }}
      >
        {t.rewardsTitle}
      </h1>

      {/* Eco Balance Hero Card */}
      <div
        className="flex flex-col items-center rounded-[26px] border px-[20px] pt-[22px] pb-[22px] shadow-[0_6px_26px_rgba(0,0,0,0.05)]"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <span
          className="text-[12px] font-semibold tracking-[1.2px] uppercase"
          style={{ color: colors.secondary }}
        >
          {t.ecoBalance}
        </span>

        <div className="mt-[10px] flex items-center gap-[10px]">
          <StarCircleIcon size={30} bgColor={GREEN} />
          <span
            className="tabular-nums text-[42px] leading-none font-bold tracking-[-1.2px]"
            style={{ color: colors.text }}
          >
            {availablePoints}
          </span>
          <span className="text-[16px] font-medium" style={{ color: colors.secondary }}>
            {t.points}
          </span>
        </div>

        <div
          className="mt-[10px] flex items-center gap-[8px] text-[13px]"
          style={{ color: colors.secondary }}
        >
          <span className="tabular-nums">
            {earnedPoints} {t.earnedLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {spentPoints} {t.spentLabel}
          </span>
        </div>
      </div>

      {/* Apple-style Eco Badges */}
      <div>
        <h2
          className="mb-[10px] text-[18px] font-bold tracking-[-0.3px]"
          style={{ color: colors.text }}
        >
          {language === 'ro' ? 'Badge-uri eco' : 'Eco Badges'}
        </h2>
        <div className="grid grid-cols-4 gap-[10px]">
          {[
            {
              id: 'first',
              label: language === 'ro' ? 'Primul pas' : 'First Scan',
              target: 10,
              unlocked: earnedPoints >= 10,
              gradient: 'linear-gradient(145deg, #34D399 0%, #059669 100%)',
              glow: 'rgba(52, 211, 153, 0.35)',
              icon: <Leaf size={22} color="#FFFFFF" strokeWidth={2.2} />,
            },
            {
              id: 'scout',
              label: language === 'ro' ? 'Eco Scout' : 'Eco Scout',
              target: 50,
              unlocked: earnedPoints >= 50,
              gradient: 'linear-gradient(145deg, #38BDF8 0%, #0284C7 100%)',
              glow: 'rgba(56, 189, 248, 0.35)',
              icon: <Sparkles size={22} color="#FFFFFF" strokeWidth={2.2} />,
            },
            {
              id: 'streak',
              label: language === 'ro' ? 'Guardian' : 'Guardian',
              target: 150,
              unlocked: earnedPoints >= 150,
              gradient: 'linear-gradient(145deg, #FBBF24 0%, #D97706 100%)',
              glow: 'rgba(251, 191, 36, 0.38)',
              icon: <Flame size={22} color="#FFFFFF" strokeWidth={2.2} />,
            },
            {
              id: 'champ',
              label: language === 'ro' ? 'Campion' : 'Champion',
              target: 300,
              unlocked: earnedPoints >= 300 || redemptions.length >= 1,
              gradient: 'linear-gradient(145deg, #A78BFA 0%, #7C3AED 100%)',
              glow: 'rgba(167, 139, 250, 0.38)',
              icon: <Award size={22} color="#FFFFFF" strokeWidth={2.2} />,
            },
          ].map((badge) => (
            <div
              key={badge.id}
              className="flex flex-col items-center rounded-[18px] border px-[6px] py-[12px] text-center"
              style={{
                backgroundColor: colors.surface,
                borderColor: badge.unlocked ? 'rgba(255,255,255,0.16)' : colors.border,
                opacity: badge.unlocked ? 1 : 0.45,
              }}
            >
              <div
                className="flex h-[52px] w-[52px] items-center justify-center rounded-full border-[2px] border-white/30"
                style={{
                  background: badge.unlocked
                    ? badge.gradient
                    : isDark
                      ? '#2C2C2E'
                      : '#D1D1D6',
                  boxShadow: badge.unlocked ? `0 6px 18px ${badge.glow}` : 'none',
                }}
              >
                {badge.icon}
              </div>
              <span
                className="mt-[8px] line-clamp-1 text-[11px] font-semibold"
                style={{ color: colors.text }}
              >
                {badge.label}
              </span>
              <span
                className="tabular-nums mt-[1px] text-[10px]"
                style={{ color: colors.secondary }}
              >
                {badge.unlocked
                  ? language === 'ro'
                    ? 'Obținut'
                    : 'Earned'
                  : `${badge.target} pts`}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Glisse Segmented Control */}
      <div className="flex justify-center">
        <SegmentedControl
          size="lg"
          className="blob-rewards-segmented"
          value={segment}
          onValueChange={(v) => setSegment(v as 'available' | 'vouchers')}
          items={[
            { value: 'available', label: t.availableRewards },
            {
              value: 'vouchers',
              label: `${t.myVouchers}${redemptions.length ? ` (${redemptions.length})` : ''}`,
            },
          ]}
        />
      </div>

      {/* Available Partner Rewards */}
      {segment === 'available' && (
        <div className="flex flex-col gap-[12px]">
          {activeRewards.length === 0 ? (
            <div
              className="rounded-[22px] px-[20px] py-[28px] text-center text-[14.5px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
              style={{ backgroundColor: colors.surface, color: colors.secondary }}
            >
              {t.noRewardsAvailable}
            </div>
          ) : (
            activeRewards.map((reward) => {
              const canAfford = availablePoints >= reward.pointsCost;
              const remainingStock =
                reward.stockLimit !== undefined
                  ? Math.max(0, reward.stockLimit - reward.redemptionCount)
                  : null;

              return (
                <div
                  key={reward.id}
                  className="flex flex-col gap-[12px] rounded-[22px] border p-[16px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
                  style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                >
                  <div className="flex items-start gap-[12px]">
                    <div
                      className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[13px]"
                      style={{
                        backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
                      }}
                    >
                      {reward.photoUrl || reward.photoDataUrl ? (
                        <img
                          src={reward.photoUrl || reward.photoDataUrl}
                          alt={reward.title}
                          className="h-full w-full rounded-[13px] object-cover"
                        />
                      ) : (
                        <CategoryIcon category={reward.category} color={GREEN} />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate text-[12.5px] font-medium"
                        style={{ color: colors.secondary }}
                      >
                        {reward.partnerName}
                        {remainingStock !== null ? ` · ${remainingStock} left` : ''}
                      </div>
                      <h3
                        className="mt-[1px] text-[16px] leading-snug font-semibold"
                        style={{ color: colors.text }}
                      >
                        {reward.title}
                      </h3>
                      <p
                        className="mt-[3px] text-[13.5px] leading-[1.35]"
                        style={{ color: colors.secondary }}
                      >
                        {reward.description}
                      </p>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between gap-[10px] border-t pt-[12px]"
                    style={{ borderColor: colors.border }}
                  >
                    <div className="flex min-w-0 items-center gap-[6px]">
                      <StarCircleIcon size={18} bgColor={canAfford ? GREEN : '#8E8E93'} />
                      <span
                        className="tabular-nums whitespace-nowrap text-[15px] font-bold"
                        style={{ color: canAfford ? colors.text : colors.secondary }}
                      >
                        {reward.pointsCost} {t.points}
                      </span>
                    </div>

                    <Button
                      type="button"
                      variant={canAfford ? 'filled' : 'glass'}
                      tint={canAfford ? GREEN : undefined}
                      size="md"
                      className="shrink-0 whitespace-nowrap"
                      onClick={() => openConfirmSheet(reward)}
                    >
                      {t.redeem}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* My Redeemed Vouchers */}
      {segment === 'vouchers' && (
        <div className="flex flex-col gap-[12px]">
          {redemptions.length === 0 ? (
            <div
              className="rounded-[22px] px-[20px] py-[28px] text-center text-[14.5px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
              style={{ backgroundColor: colors.surface, color: colors.secondary }}
            >
              {t.noVouchersYet}
            </div>
          ) : (
            redemptions.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-[12px] rounded-[22px] border p-[16px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
                style={{ backgroundColor: colors.surface, borderColor: colors.border }}
              >
                <div
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[13px]"
                  style={{
                    backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
                  }}
                >
                  <Ticket size={20} color={GREEN} />
                </div>

                <div className="min-w-0 flex-1">
                  <div
                    className="truncate text-[12.5px]"
                    style={{ color: colors.secondary }}
                  >
                    {item.partnerName} · {new Date(item.redeemedAt).toLocaleDateString()}
                  </div>
                  <div
                    className="truncate text-[15.5px] font-semibold"
                    style={{ color: colors.text }}
                  >
                    {item.rewardTitle}
                  </div>
                  <div
                    className="mt-[4px] font-mono text-[13px] font-bold tracking-wider"
                    style={{ color: GREEN }}
                  >
                    {item.code}
                  </div>
                </div>

                <span
                  className="tabular-nums text-[13px] font-semibold"
                  style={{ color: colors.secondary }}
                >
                  -{item.pointsCost}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Redemption Confirmation Glisse Sheet */}
      <Sheet
        open={Boolean(selectedReward)}
        onOpenChange={(open) => {
          if (!open && redeemState !== 'loading') closeSheet();
        }}
        handle
        closeButton={redeemState !== 'loading'}
        title={redeemState === 'success' ? t.redeemSuccess : t.redeemReward}
      >
        {selectedReward && redeemState !== 'success' && (() => {
          const canAfford = availablePoints >= selectedReward.pointsCost;
          const missing = selectedReward.pointsCost - availablePoints;
          const remainingAfter = Math.max(0, availablePoints - selectedReward.pointsCost);

          return (
            <div className="flex flex-col gap-[14px] pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
              <div
                className="flex items-center gap-[12px] rounded-[20px] p-[14px] shadow-[0_2px_10px_rgba(0,0,0,0.045)]"
                style={{
                  backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
                }}
              >
                <div
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px]"
                  style={{ backgroundColor: 'rgba(40, 205, 65, 0.14)' }}
                >
                  <CategoryIcon category={selectedReward.category} color={GREEN} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px]" style={{ color: colors.secondary }}>
                    {selectedReward.partnerName}
                  </div>
                  <div className="text-[16px] font-semibold" style={{ color: colors.text }}>
                    {selectedReward.title}
                  </div>
                </div>
              </div>

              <div
                className="flex flex-col gap-[10px] rounded-[20px] p-[14px] shadow-[0_2px_10px_rgba(0,0,0,0.045)]"
                style={{
                  backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
                }}
              >
                <div className="flex items-center justify-between text-[14px]">
                  <span style={{ color: colors.secondary }}>{t.balanceBefore}</span>
                  <span className="tabular-nums font-semibold" style={{ color: colors.text }}>
                    {availablePoints} {t.points}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[14px]">
                  <span style={{ color: colors.secondary }}>{t.pointsCost}</span>
                  <span className="tabular-nums font-semibold" style={{ color: GREEN }}>
                    -{selectedReward.pointsCost} {t.points}
                  </span>
                </div>
                <div className="h-[0.5px]" style={{ backgroundColor: colors.border }} />
                <div className="flex items-center justify-between text-[14.5px] font-bold">
                  <span style={{ color: colors.text }}>{t.balanceAfter}</span>
                  <span
                    className="tabular-nums"
                    style={{ color: canAfford ? colors.text : '#FF3B30' }}
                  >
                    {canAfford ? `${remainingAfter} ${t.points}` : t.insufficientPoints}
                  </span>
                </div>
              </div>

              {!canAfford && (
                <p className="text-center text-[13.5px] font-medium text-[#FF3B30]">
                  {t.needMorePoints} {missing} {t.points}.
                </p>
              )}

              <Button
                type="button"
                variant="filled"
                tint={GREEN}
                size="lg"
                disabled={!canAfford}
                loading={redeemState === 'loading'}
                onClick={() => void handleConfirmRedeem()}
                className="w-full !h-[50px] !text-[16px] font-semibold"
              >
                {redeemState === 'loading' ? t.redeeming : t.confirmRedeem}
              </Button>
            </div>
          );
        })()}

        {redeemState === 'success' && createdVoucher && (
          <div className="flex flex-col items-center gap-[14px] py-[8px] text-center">
            <div
              className="flex h-[56px] w-[56px] items-center justify-center rounded-full"
              style={{ backgroundColor: 'rgba(40, 205, 65, 0.16)' }}
            >
              <CheckCircle2 size={30} color={GREEN} />
            </div>

            <div>
              <div className="text-[13px]" style={{ color: colors.secondary }}>
                {createdVoucher.partnerName}
              </div>
              <div className="mt-[2px] text-[17px] font-bold" style={{ color: colors.text }}>
                {createdVoucher.rewardTitle}
              </div>
            </div>

            <div
              className="w-full rounded-[18px] px-[16px] py-[14px] shadow-[0_2px_10px_rgba(0,0,0,0.045)]"
              style={{
                backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
              }}
            >
              <div className="text-[11.5px] uppercase tracking-[0.8px]" style={{ color: colors.secondary }}>
                {t.voucherCode}
              </div>
              <div
                className="mt-[4px] font-mono text-[22px] font-bold tracking-widest"
                style={{ color: GREEN }}
              >
                {createdVoucher.code}
              </div>
            </div>

            <div className="flex w-full gap-[10px]">
              <Button
                type="button"
                variant="glass"
                size="lg"
                className="flex-1 !h-[46px]"
                onClick={() => {
                  closeSheet();
                  setSegment('vouchers');
                }}
              >
                {t.viewVouchers}
              </Button>
              <Button
                type="button"
                variant="filled"
                tint={GREEN}
                size="lg"
                className="flex-1 !h-[46px] font-semibold"
                onClick={closeSheet}
              >
                {t.done}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
