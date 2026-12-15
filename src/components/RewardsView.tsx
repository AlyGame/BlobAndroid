import React, { useMemo, useRef, useState } from 'react';
import {
  Bike,
  Building2,
  CheckCircle2,
  Cloud,
  Coffee,
  ImagePlus,
  Leaf,
  LogOut,
  Plus,
  ShoppingBag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { Button, Input, SegmentedControl, Select, Sheet } from 'glisse';
import { copy, GREEN } from '../copy';
import type {
  Language,
  PartnerAccount,
  PartnerCategory,
  PortalSession,
  Reward,
  RewardCategory,
  RewardRedemption,
  ThemeColors,
} from '../types';
import {
  DEMO_PARTNER_EMAIL,
  hashPassword,
  verifyPartnerCredentials,
} from '../services/cloudkit';
import { compressRewardImageFile, sanitizeImageUrl } from '../utils/image';
import { StarCircleIcon } from './BlobIcons';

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
  partners: PartnerAccount[];
  portalSession: PortalSession | null;
  onAuthenticatedPartner: (session: PortalSession) => void;
  onRegisterPartner: (partner: PartnerAccount) => Promise<void>;
  onPartnerSignOut: () => void;
  onCreateOffer: (offer: Omit<Reward, 'id' | 'redemptionCount' | 'createdAt'>) => Promise<void>;
  onDeleteOffer: (rewardId: string) => Promise<void>;
  onOpenFullPortal?: () => void;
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
  partners,
  portalSession,
  onAuthenticatedPartner,
  onRegisterPartner,
  onPartnerSignOut,
  onCreateOffer,
  onDeleteOffer,
  onOpenFullPortal,
}: Props) {
  const t = copy[language];
  const [segment, setSegment] = useState<'available' | 'vouchers'>('available');
  const [selectedReward, setSelectedReward] = useState<Reward | null>(null);
  const [redeemState, setRedeemState] = useState<'confirm' | 'loading' | 'success'>('confirm');
  const [createdVoucher, setCreatedVoucher] = useState<RewardRedemption | null>(null);

  // Business Offer Upload Sheet state (CloudKit BusinessPartner + BusinessOffer routes)
  const [businessSheetOpen, setBusinessSheetOpen] = useState(false);
  const [partnerAuthMode, setPartnerAuthMode] = useState<'signin' | 'signup'>('signin');
  const [partnerEmail, setPartnerEmail] = useState('');
  const [partnerPassword, setPartnerPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [partnerCity, setPartnerCity] = useState('Bucharest');
  const [partnerCategory, setPartnerCategory] = useState<PartnerCategory>('cafe');
  const [partnerAuthError, setPartnerAuthError] = useState<string | null>(null);
  const [partnerAuthLoading, setPartnerAuthLoading] = useState(false);

  // Offer Creation Fields
  const [offerTitle, setOfferTitle] = useState('');
  const [offerDesc, setOfferDesc] = useState('');
  const [offerPoints, setOfferPoints] = useState('25');
  const [offerStock, setOfferStock] = useState('');
  const [offerCategory, setOfferCategory] = useState<RewardCategory>('food');
  const [offerImageUrl, setOfferImageUrl] = useState('');
  const [offerUploading, setOfferUploading] = useState(false);
  const [offerSuccess, setOfferSuccess] = useState(false);
  const offerImageInputRef = useRef<HTMLInputElement>(null);

  const activeRewards = useMemo(
    () =>
      rewards.filter(
        (r) => r.active && (r.stockLimit === undefined || r.redemptionCount < r.stockLimit)
      ),
    [rewards]
  );

  const activePartner = useMemo(() => {
    if (portalSession?.role !== 'partner' || !portalSession.partnerId) return null;
    return partners.find((p) => p.id === portalSession.partnerId) ?? null;
  }, [portalSession, partners]);

  const partnerOffers = useMemo(() => {
    if (portalSession?.role !== 'partner' || !portalSession.partnerId) return [];
    return rewards.filter((r) => r.partnerId === portalSession.partnerId);
  }, [rewards, portalSession]);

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

  const handlePartnerAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPartnerAuthError(null);
    const cleanEmail = partnerEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setPartnerAuthError(t.invalidCredentials);
      return;
    }

    if (partnerAuthMode === 'signup') {
      if (businessName.trim().length < 2) {
        setPartnerAuthError(t.nameShort);
        return;
      }
      if (partnerPassword.length < 6) {
        setPartnerAuthError(t.passwordShort);
        return;
      }
      if (partners.some((p) => p.email.toLowerCase() === cleanEmail)) {
        setPartnerAuthError(t.emailExists);
        return;
      }

      setPartnerAuthLoading(true);
      try {
        const pwHash = await hashPassword(partnerPassword);
        const newPartner: PartnerAccount = {
          id: `partner-${Date.now()}`,
          businessName: businessName.trim(),
          email: cleanEmail,
          passwordHash: pwHash,
          category: partnerCategory,
          city: partnerCity.trim() || 'Bucharest',
          status: 'active',
          createdAt: Date.now(),
        };
        await onRegisterPartner(newPartner);
        onAuthenticatedPartner({
          role: 'partner',
          email: newPartner.email,
          name: newPartner.businessName,
          partnerId: newPartner.id,
        });
      } finally {
        setPartnerAuthLoading(false);
      }
      return;
    }

    setPartnerAuthLoading(true);
    try {
      const match = await verifyPartnerCredentials(cleanEmail, partnerPassword, partners);
      if (!match) {
        setPartnerAuthError(t.invalidCredentials);
        return;
      }
      if (match.status === 'suspended') {
        setPartnerAuthError(t.accountSuspended);
        return;
      }
      onAuthenticatedPartner({
        role: 'partner',
        email: match.email,
        name: match.businessName,
        partnerId: match.id,
      });
    } finally {
      setPartnerAuthLoading(false);
    }
  };

  const handleSelectOfferImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressRewardImageFile(file);
      setOfferImageUrl(compressed);
    } catch {
      // ignore invalid image
    }
  };

  const handleUploadOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (portalSession?.role !== 'partner' || !portalSession.partnerId) return;
    if (!offerTitle.trim()) return;

    const cost = Math.max(5, Number.parseInt(offerPoints, 10) || 25);
    const parsedStock = offerStock.trim()
      ? Math.max(1, Number.parseInt(offerStock, 10) || 1)
      : undefined;

    setOfferUploading(true);
    setOfferSuccess(false);
    try {
      await onCreateOffer({
        partnerId: portalSession.partnerId,
        partnerName: activePartner?.businessName || portalSession.name,
        title: offerTitle.trim(),
        description:
          offerDesc.trim() ||
          (language === 'ro' ? 'Disponibil în locația partenerului.' : 'Redeemable at partner location.'),
        imageUrl: sanitizeImageUrl(offerImageUrl),
        pointsCost: cost,
        stockLimit: parsedStock,
        category: offerCategory,
        active: true,
      });
      setOfferTitle('');
      setOfferDesc('');
      setOfferPoints('25');
      setOfferStock('');
      setOfferImageUrl('');
      setOfferSuccess(true);
    } finally {
      setOfferUploading(false);
    }
  };

  const cardSurface = isDark ? '#2C2C2E' : '#FFFFFF';

  return (
    <div
      className="tab-enter blob-scroll-pad flex flex-col gap-[20px] px-[20px]"
      style={{ paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))' }}
    >
      {/* Header with Business Offer Upload Trigger */}
      <div className="flex items-center justify-between gap-[10px]">
        <h1
          className="text-[34px] leading-[1.15] font-bold tracking-[-0.8px]"
          style={{ color: colors.text }}
        >
          {t.rewardsTitle}
        </h1>

        <Button
          type="button"
          variant="glass"
          size="sm"
          tint={GREEN}
          icon={<Building2 size={14} />}
          onClick={() => {
            setOfferSuccess(false);
            setPartnerAuthError(null);
            setBusinessSheetOpen(true);
          }}
          className="shrink-0 whitespace-nowrap"
        >
          {t.businessUploadTrigger}
        </Button>
      </div>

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
              const safeImg = sanitizeImageUrl(reward.imageUrl);

              return (
                <div
                  key={reward.id}
                  className="overflow-hidden rounded-[22px] border shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
                  style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                >
                  {safeImg && (
                    <div className="relative h-[148px] w-full overflow-hidden bg-black/5 dark:bg-white/5">
                      <img
                        src={safeImg}
                        alt={reward.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="flex flex-col gap-[12px] p-[16px]">
                    <div className="flex items-start gap-[12px]">
                      {!safeImg && (
                        <div
                          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[13px]"
                          style={{
                            backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
                          }}
                        >
                          <CategoryIcon category={reward.category} color={GREEN} />
                        </div>
                      )}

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
            redemptions.map((item) => {
              const matchedRewardImg = sanitizeImageUrl(
                rewards.find((r) => r.id === item.rewardId)?.imageUrl
              );
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-[12px] rounded-[22px] border p-[16px] shadow-[0_4px_20px_rgba(0,0,0,0.045)]"
                  style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                >
                  {matchedRewardImg ? (
                    <img
                      src={matchedRewardImg}
                      alt={item.rewardTitle}
                      referrerPolicy="no-referrer"
                      className="h-[46px] w-[46px] shrink-0 rounded-[13px] object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[13px]"
                      style={{
                        backgroundColor: isDark ? 'rgba(40, 205, 65, 0.16)' : '#E6F8EC',
                      }}
                    >
                      <Ticket size={20} color={GREEN} />
                    </div>
                  )}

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
              );
            })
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
          const selectedImg = sanitizeImageUrl(selectedReward.imageUrl);

          return (
            <div className="flex flex-col gap-[14px] pb-[8px]">
              <div
                className="overflow-hidden rounded-[20px] shadow-[0_2px_10px_rgba(0,0,0,0.045)]"
                style={{
                  backgroundColor: cardSurface,
                }}
              >
                {selectedImg && (
                  <img
                    src={selectedImg}
                    alt={selectedReward.title}
                    referrerPolicy="no-referrer"
                    className="h-[132px] w-full object-cover"
                  />
                )}
                <div className="flex items-center gap-[12px] p-[14px]">
                  {!selectedImg && (
                    <div
                      className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px]"
                      style={{ backgroundColor: 'rgba(40, 205, 65, 0.14)' }}
                    >
                      <CategoryIcon category={selectedReward.category} color={GREEN} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px]" style={{ color: colors.secondary }}>
                      {selectedReward.partnerName}
                    </div>
                    <div className="text-[16px] font-semibold" style={{ color: colors.text }}>
                      {selectedReward.title}
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="flex flex-col gap-[10px] rounded-[20px] p-[14px] shadow-[0_2px_10px_rgba(0,0,0,0.045)]"
                style={{
                  backgroundColor: cardSurface,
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
                backgroundColor: cardSurface,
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

      {/* Business Offer Upload Sheet (CloudKit BusinessPartner & BusinessOffer routes) */}
      <Sheet
        open={businessSheetOpen}
        onOpenChange={setBusinessSheetOpen}
        handle
        closeButton
        title={t.businessSheetTitle}
      >
        <div className="flex flex-col gap-[14px] pb-[10px]">
          {portalSession?.role !== 'partner' ? (
            <form onSubmit={handlePartnerAuthSubmit} className="flex flex-col gap-[12px]">
              <SegmentedControl
                size="md"
                className="blob-full-segmented"
                value={partnerAuthMode}
                onValueChange={(v) => {
                  setPartnerAuthMode(v as 'signin' | 'signup');
                  setPartnerAuthError(null);
                }}
                items={[
                  { value: 'signin', label: t.signIn },
                  { value: 'signup', label: t.signUp },
                ]}
              />

              <div
                className="flex flex-col gap-[10px] rounded-[18px] p-[14px]"
                style={{ backgroundColor: cardSurface }}
              >
                {partnerAuthMode === 'signup' && (
                  <>
                    <Input
                      size="md"
                      value={businessName}
                      onValueChange={setBusinessName}
                      placeholder={t.businessName}
                      maxLength={48}
                      style={{ maxWidth: '100%' }}
                    />
                    <div className="grid grid-cols-2 gap-[8px]">
                      <Select
                        size="md"
                        value={partnerCategory}
                        onValueChange={(v) => setPartnerCategory(v as PartnerCategory)}
                        items={[
                          { value: 'cafe', label: 'Cafe & Food' },
                          { value: 'mobility', label: 'Mobility' },
                          { value: 'retail', label: 'Zero-Waste' },
                          { value: 'wellness', label: 'Wellness' },
                          { value: 'services', label: 'Services' },
                        ]}
                        style={{ width: '100%' }}
                      />
                      <Input
                        size="md"
                        value={partnerCity}
                        onValueChange={setPartnerCity}
                        placeholder={t.city}
                        maxLength={32}
                        style={{ maxWidth: '100%' }}
                      />
                    </div>
                  </>
                )}

                <Input
                  size="md"
                  type="email"
                  value={partnerEmail}
                  onValueChange={setPartnerEmail}
                  placeholder={DEMO_PARTNER_EMAIL}
                  style={{ maxWidth: '100%' }}
                />
                <Input
                  size="md"
                  type="password"
                  value={partnerPassword}
                  onValueChange={setPartnerPassword}
                  placeholder={t.password}
                  style={{ maxWidth: '100%' }}
                />

                {partnerAuthMode === 'signin' && (
                  <div className="flex items-center justify-between text-[12px]" style={{ color: colors.secondary }}>
                    <span>{DEMO_PARTNER_EMAIL} · partner123</span>
                    <button
                      type="button"
                      className="font-semibold hover:underline"
                      style={{ color: GREEN }}
                      onClick={() => {
                        setPartnerEmail(DEMO_PARTNER_EMAIL);
                        setPartnerPassword('partner123');
                        setPartnerAuthError(null);
                      }}
                    >
                      {t.demoPartnerFill}
                    </button>
                  </div>
                )}
              </div>

              {partnerAuthError && (
                <p className="text-[13px] font-medium text-[#FF3B30]">{partnerAuthError}</p>
              )}

              <Button
                type="submit"
                variant="filled"
                tint={GREEN}
                size="lg"
                loading={partnerAuthLoading}
                className="w-full !h-[48px] font-semibold"
              >
                {partnerAuthMode === 'signup' ? t.createPartnerAccount : t.signInPartner}
              </Button>
            </form>
          ) : (
            <div className="flex flex-col gap-[14px]">
              {/* Signed-in Partner Strip */}
              <div
                className="flex items-center justify-between gap-[10px] rounded-[18px] px-[14px] py-[11px]"
                style={{ backgroundColor: cardSurface }}
              >
                <div className="min-w-0">
                  <div className="text-[11.5px]" style={{ color: colors.secondary }}>
                    {t.businessSignedInAs}
                  </div>
                  <div className="truncate text-[15px] font-bold" style={{ color: colors.text }}>
                    {activePartner?.businessName || portalSession.name}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  icon={<LogOut size={13} />}
                  onClick={onPartnerSignOut}
                >
                  {t.signOut}
                </Button>
              </div>

              {/* Upload Business Offer to CloudKit Form */}
              <form
                onSubmit={handleUploadOffer}
                className="flex flex-col gap-[10px] rounded-[18px] p-[14px]"
                style={{ backgroundColor: cardSurface }}
              >
                <div className="flex items-center gap-[7px]">
                  <Cloud size={15} color={GREEN} />
                  <span className="text-[13.5px] font-semibold" style={{ color: colors.text }}>
                    {t.createReward}
                  </span>
                </div>

                <Input
                  size="md"
                  value={offerTitle}
                  onValueChange={setOfferTitle}
                  placeholder={t.rewardTitle}
                  maxLength={60}
                  required
                  style={{ maxWidth: '100%' }}
                />

                <Input
                  size="md"
                  value={offerDesc}
                  onValueChange={setOfferDesc}
                  placeholder={t.rewardDescription}
                  maxLength={120}
                  style={{ maxWidth: '100%' }}
                />

                <div className="grid grid-cols-3 gap-[8px]">
                  <Input
                    size="md"
                    type="number"
                    min={5}
                    max={10000}
                    value={offerPoints}
                    onValueChange={setOfferPoints}
                    placeholder={t.pointsCost}
                    style={{ maxWidth: '100%' }}
                  />
                  <Input
                    size="md"
                    type="number"
                    min={1}
                    value={offerStock}
                    onValueChange={setOfferStock}
                    placeholder="Stoc (∞)"
                    style={{ maxWidth: '100%' }}
                  />
                  <Select
                    size="md"
                    value={offerCategory}
                    onValueChange={(v) => setOfferCategory(v as RewardCategory)}
                    items={[
                      { value: 'food', label: 'Food' },
                      { value: 'mobility', label: 'Mobility' },
                      { value: 'shopping', label: 'Retail' },
                      { value: 'eco', label: 'Eco' },
                    ]}
                    style={{ width: '100%' }}
                  />
                </div>

                {/* Reward Image Upload & Preview */}
                <div className="flex flex-col gap-[8px]">
                  <input
                    ref={offerImageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleSelectOfferImage(e)}
                  />
                  {sanitizeImageUrl(offerImageUrl) ? (
                    <div className="relative overflow-hidden rounded-[12px] border" style={{ borderColor: colors.border }}>
                      <img
                        src={sanitizeImageUrl(offerImageUrl)}
                        alt={offerTitle || t.rewardImageLabel}
                        referrerPolicy="no-referrer"
                        className="h-[112px] w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setOfferImageUrl('')}
                        aria-label={t.rewardImageRemove}
                        className="absolute top-[6px] right-[6px] flex h-[26px] w-[26px] items-center justify-center rounded-full bg-black/65 text-white"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => offerImageInputRef.current?.click()}
                      className="flex h-[54px] w-full items-center justify-center gap-[8px] rounded-[12px] border border-dashed text-[13px] font-medium transition-opacity hover:opacity-80"
                      style={{ borderColor: colors.border, color: colors.secondary }}
                    >
                      <ImagePlus size={16} color={GREEN} />
                      <span>{t.rewardImageUpload}</span>
                    </button>
                  )}
                </div>

                {offerSuccess && (
                  <div className="flex items-center gap-[6px] text-[12.5px] font-semibold" style={{ color: GREEN }}>
                    <CheckCircle2 size={14} />
                    <span>{t.offerUploadedToast}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="filled"
                  tint={GREEN}
                  size="lg"
                  icon={<Plus size={16} />}
                  loading={offerUploading}
                  className="mt-[2px] w-full !h-[46px] font-semibold"
                >
                  {t.uploadOfferBtn}
                </Button>
              </form>

              {/* Partner's Active Uploaded Offers */}
              {partnerOffers.length > 0 && (
                <div className="flex flex-col gap-[8px]">
                  <div className="px-[4px] text-[12px] font-semibold uppercase tracking-[0.4px]" style={{ color: colors.secondary }}>
                    {t.manageBusinessOffers} ({partnerOffers.length})
                  </div>
                  {partnerOffers.map((item) => {
                    const thumb = sanitizeImageUrl(item.imageUrl);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-[10px] rounded-[16px] px-[13px] py-[10px]"
                        style={{ backgroundColor: cardSurface }}
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-[38px] w-[46px] shrink-0 rounded-[9px] object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[14px] font-semibold" style={{ color: colors.text }}>
                            {item.title}
                          </div>
                          <div className="text-[12px]" style={{ color: colors.secondary }}>
                            {item.pointsCost} {t.pts} · {item.redemptionCount} {t.spentLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteOffer(item.id)}
                          aria-label={t.deleteReward}
                          className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[#FF3B30] hover:bg-black/5"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {onOpenFullPortal && (
                <Button
                  type="button"
                  variant="glass"
                  size="md"
                  onClick={() => {
                    setBusinessSheetOpen(false);
                    onOpenFullPortal();
                  }}
                  className="w-full"
                >
                  {t.openFullPortal}
                </Button>
              )}
            </div>
          )}
        </div>
      </Sheet>
    </div>
  );
}
