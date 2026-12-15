import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Check,
  Coffee,
  Copy,
  Gift,
  ImagePlus,
  Leaf,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { Button, Dialog, Input, Modal, Select, Switch } from 'glisse';
import { copy, GREEN } from '../copy';
import type {
  Language,
  PartnerAccount,
  PortalSession,
  Reward,
  RewardCategory,
  RewardRedemption,
  ThemeColors,
} from '../types';
import { compressRewardImageFile, sanitizeImageUrl } from '../utils/image';
import { getAssetUrl } from '../utils/platform';

type Props = {
  session: PortalSession;
  partner?: PartnerAccount;
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  rewards: Reward[];
  redemptions: RewardRedemption[];
  onCreateReward: (reward: Omit<Reward, 'id' | 'redemptionCount' | 'createdAt'>) => Promise<void>;
  onUpdateReward: (reward: Reward) => Promise<void>;
  onDeleteReward: (rewardId: string) => Promise<void>;
  onSignOut: () => void;
  onBackToApp: () => void;
  onToggleTheme?: () => void;
};

type Section = 'rewards' | 'redemptions';
type OfferFilter = 'all' | 'active' | 'paused';

function CategoryFallbackIcon({ category, color }: { category: RewardCategory; color: string }) {
  switch (category) {
    case 'food':
      return <Coffee size={15} color={color} />;
    case 'mobility':
      return <Bike size={15} color={color} />;
    case 'shopping':
      return <ShoppingBag size={15} color={color} />;
    default:
      return <Leaf size={15} color={color} />;
  }
}

export function PartnerDashboard({
  session,
  partner,
  language,
  isDark,
  rewards,
  redemptions,
  onCreateReward,
  onUpdateReward,
  onDeleteReward,
  onSignOut,
  onBackToApp,
  onToggleTheme,
}: Props) {
  const t = copy[language];
  const [section, setSection] = useState<Section>('rewards');
  const [search, setSearch] = useState('');
  const [offerFilter, setOfferFilter] = useState<OfferFilter>('all');
  const [copiedVoucherId, setCopiedVoucherId] = useState<string | null>(null);

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReward, setEditingReward] = useState<Reward | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);
  const [pointsCost, setPointsCost] = useState('25');
  const [stockLimit, setStockLimit] = useState('');
  const [category, setCategory] = useState<RewardCategory>('food');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Delete confirmation Dialog state
  const [deleteTarget, setDeleteTarget] = useState<Reward | null>(null);

  const partnerId = session.partnerId || partner?.id || '';
  const partnerName = partner?.businessName || session.name;

  const surfaceBg = isDark ? '#13161B' : '#FFFFFF';
  const canvasBg = isDark ? '#0B0D10' : '#F6F7F9';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.08)' : '#E5E7EB';
  const textPrimary = isDark ? '#F3F4F6' : '#0F172A';
  const textMuted = isDark ? '#9CA3AF' : '#64748B';
  const subtleBg = isDark ? 'rgba(255, 255, 255, 0.04)' : '#F8FAFC';

  const partnerRewards = useMemo(
    () => rewards.filter((r) => r.partnerId === partnerId),
    [rewards, partnerId]
  );

  const partnerRedemptions = useMemo(
    () => redemptions.filter((r) => r.partnerId === partnerId),
    [redemptions, partnerId]
  );

  const filteredRewards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partnerRewards.filter((r) => {
      if (offerFilter === 'active' && !r.active) return false;
      if (offerFilter === 'paused' && r.active) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [partnerRewards, offerFilter, search]);

  const filteredRedemptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return partnerRedemptions;
    return partnerRedemptions.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.rewardTitle.toLowerCase().includes(q) ||
        r.username.toLowerCase().includes(q)
    );
  }, [partnerRedemptions, search]);

  const totalRedemptionsCount = useMemo(
    () => partnerRewards.reduce((acc, r) => acc + r.redemptionCount, 0),
    [partnerRewards]
  );

  const totalPointsRedeemed = useMemo(
    () => partnerRewards.reduce((acc, r) => acc + r.redemptionCount * r.pointsCost, 0),
    [partnerRewards]
  );

  const activeCount = useMemo(
    () => partnerRewards.filter((r) => r.active).length,
    [partnerRewards]
  );

  const openCreateModal = () => {
    setEditingReward(null);
    setTitle('');
    setDescription('');
    setImageUrl('');
    setImageError(null);
    setPointsCost('25');
    setStockLimit('');
    setCategory('food');
    setActive(true);
    setModalOpen(true);
  };

  const openEditModal = (reward: Reward) => {
    setEditingReward(reward);
    setTitle(reward.title);
    setDescription(reward.description);
    setImageUrl(reward.imageUrl || '');
    setImageError(null);
    setPointsCost(String(reward.pointsCost));
    setStockLimit(reward.stockLimit ? String(reward.stockLimit) : '');
    setCategory(reward.category);
    setActive(reward.active);
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    try {
      const compressed = await compressRewardImageFile(file);
      setImageUrl(compressed);
    } catch {
      setImageError(
        language === 'ro'
          ? 'Fișierul selectat nu a putut fi procesat ca imagine.'
          : 'Selected file could not be processed as an image.'
      );
    }
  };

  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const cost = Math.max(5, Number.parseInt(pointsCost, 10) || 20);
    const parsedStock = stockLimit.trim()
      ? Math.max(1, Number.parseInt(stockLimit, 10) || 1)
      : undefined;
    const safeImage = sanitizeImageUrl(imageUrl);

    setSaving(true);
    try {
      if (editingReward) {
        await onUpdateReward({
          ...editingReward,
          title: title.trim(),
          description: description.trim(),
          imageUrl: safeImage,
          pointsCost: cost,
          stockLimit: parsedStock,
          category,
          active,
        });
      } else {
        await onCreateReward({
          partnerId,
          partnerName,
          title: title.trim(),
          description: description.trim() || 'Redeemable at partner location.',
          imageUrl: safeImage,
          pointsCost: cost,
          stockLimit: parsedStock,
          category,
          active,
        });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const safePreviewImage = sanitizeImageUrl(imageUrl);

  return (
    <div
      className="flex min-h-screen w-full"
      style={{ backgroundColor: canvasBg, color: textPrimary }}
    >
      {/* Fixed Left Sidebar (256px desktop, collapsible rail on smaller screens) */}
      <aside
        className="hidden w-[256px] shrink-0 flex-col justify-between border-r md:flex"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div>
          {/* Workspace Brand Header */}
          <div
            className="flex h-[56px] items-center gap-2.5 border-b px-4"
            style={{ borderColor: borderCol }}
          >
            <img
              src={getAssetUrl('assets/blob-logo.png')}
              alt="Blob"
              className="h-7 w-7 rounded-[7px] object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-bold tracking-[-0.2px]" style={{ color: textPrimary }}>
                {partnerName}
              </div>
              <div className="truncate text-[11px]" style={{ color: textMuted }}>
                {t.partnerRole}
              </div>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="flex flex-col gap-1 p-3" aria-label={t.partnerOverview}>
            <div
              className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold tracking-[0.06em] uppercase"
              style={{ color: textMuted }}
            >
              {t.partnerOverview}
            </div>

            <button
              type="button"
              onClick={() => {
                setSection('rewards');
                setSearch('');
              }}
              className="flex h-9 w-full items-center justify-between rounded-[9px] px-2.5 text-[13.5px] font-medium transition-colors"
              style={{
                backgroundColor:
                  section === 'rewards'
                    ? isDark
                      ? 'rgba(40, 205, 65, 0.14)'
                      : 'rgba(22, 163, 74, 0.1)'
                    : 'transparent',
                color:
                  section === 'rewards'
                    ? isDark
                      ? '#4ADE80'
                      : '#15803D'
                    : textPrimary,
              }}
            >
              <span className="flex items-center gap-2.5">
                <Gift size={15} />
                <span>{t.rewardsTitle}</span>
              </span>
              <span className="tabular-nums text-[12px]" style={{ color: textMuted }}>
                {partnerRewards.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSection('redemptions');
                setSearch('');
              }}
              className="flex h-9 w-full items-center justify-between rounded-[9px] px-2.5 text-[13.5px] font-medium transition-colors"
              style={{
                backgroundColor:
                  section === 'redemptions'
                    ? isDark
                      ? 'rgba(40, 205, 65, 0.14)'
                      : 'rgba(22, 163, 74, 0.1)'
                    : 'transparent',
                color:
                  section === 'redemptions'
                    ? isDark
                      ? '#4ADE80'
                      : '#15803D'
                    : textPrimary,
              }}
            >
              <span className="flex items-center gap-2.5">
                <Receipt size={15} />
                <span>{t.redemptionHistory}</span>
              </span>
              <span className="tabular-nums text-[12px]" style={{ color: textMuted }}>
                {partnerRedemptions.length}
              </span>
            </button>
          </nav>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col gap-1.5 border-t p-3" style={{ borderColor: borderCol }}>
          <button
            type="button"
            onClick={onBackToApp}
            className="flex h-8 w-full items-center gap-2 rounded-[8px] px-2.5 text-[13px] font-medium transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
            style={{ color: textPrimary }}
          >
            <ArrowLeft size={14} />
            <span>{t.backToApp}</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex h-8 w-full items-center gap-2 rounded-[8px] px-2.5 text-[13px] font-medium text-[#DC2626] transition-colors hover:bg-red-500/10"
          >
            <LogOut size={14} />
            <span>{t.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Action on Right */}
        <header
          className="sticky top-0 z-10 flex h-[56px] items-center justify-between gap-4 border-b px-5 lg:px-8"
          style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
        >
          <div className="flex min-w-0 items-center gap-2 text-[13px]">
            <span className="hidden sm:inline" style={{ color: textMuted }}>
              {partnerName}
            </span>
            <span className="hidden sm:inline" style={{ color: textMuted }}>
              /
            </span>
            <span className="truncate font-semibold" style={{ color: textPrimary }}>
              {section === 'rewards' ? t.rewardsTitle : t.redemptionHistory}
            </span>
            <span className="hidden text-[12px] md:inline" style={{ color: textMuted }}>
              · {partner?.city || 'Romania'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {/* Mobile Section Switcher */}
            <div className="flex items-center gap-1 md:hidden">
              <button
                type="button"
                onClick={() => setSection('rewards')}
                className="rounded-[7px] px-2.5 py-1 text-[12px] font-semibold"
                style={{
                  backgroundColor: section === 'rewards' ? subtleBg : 'transparent',
                  color: section === 'rewards' ? textPrimary : textMuted,
                }}
              >
                {t.rewardsTitle}
              </button>
              <button
                type="button"
                onClick={() => setSection('redemptions')}
                className="rounded-[7px] px-2.5 py-1 text-[12px] font-semibold"
                style={{
                  backgroundColor: section === 'redemptions' ? subtleBg : 'transparent',
                  color: section === 'redemptions' ? textPrimary : textMuted,
                }}
              >
                {t.redemptionHistory}
              </button>
            </div>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle theme"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] border transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                style={{ borderColor: borderCol, color: textMuted }}
              >
                {isDark ? <Sun size={14} /> : <Moon size={14} />}
              </button>
            )}

            <button
              type="button"
              onClick={onBackToApp}
              className="flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-[12.5px] font-medium md:hidden"
              style={{ borderColor: borderCol, color: textPrimary }}
            >
              <ArrowLeft size={13} />
              <span>Blob</span>
            </button>

            <Button
              type="button"
              variant="filled"
              tint={GREEN}
              size="sm"
              icon={<Plus size={15} />}
              onClick={openCreateModal}
              className="whitespace-nowrap shrink-0"
            >
              {t.createReward}
            </Button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 p-5 lg:p-8">
          {/* Single-Elevation Horizontal KPI Strip with Hairline Dividers */}
          <div
            className="grid grid-cols-2 divide-y rounded-[12px] border lg:grid-cols-4 lg:divide-x lg:divide-y-0"
            style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
          >
            {[
              { label: t.totalRewards, value: partnerRewards.length },
              { label: t.activeOffers, value: activeCount },
              { label: t.totalRedemptions, value: totalRedemptionsCount },
              { label: t.pointsRedeemed, value: totalPointsRedeemed },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="flex flex-col justify-between px-5 py-4"
                style={{ borderColor: borderCol }}
              >
                <span
                  className="text-[11.5px] font-semibold tracking-[0.04em] uppercase"
                  style={{ color: textMuted }}
                >
                  {kpi.label}
                </span>
                <span
                  className="tabular-nums mt-2 text-[26px] leading-none font-bold tracking-[-0.03em]"
                  style={{ color: textPrimary }}
                >
                  {kpi.value}
                </span>
              </div>
            ))}
          </div>

          {section === 'rewards' && (
            <div
              className="overflow-hidden rounded-[12px] border"
              style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
            >
              {/* Table Toolbar: Filter Tabs + Search */}
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3"
                style={{ borderColor: borderCol }}
              >
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['all', t.allOffersFilter, partnerRewards.length],
                      ['active', t.activeOffersFilter, activeCount],
                      ['paused', t.pausedOffersFilter, partnerRewards.length - activeCount],
                    ] as const
                  ).map(([key, label, count]) => {
                    const selected = offerFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setOfferFilter(key)}
                        className="flex items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[12.5px] font-medium transition-colors"
                        style={{
                          backgroundColor: selected ? subtleBg : 'transparent',
                          color: selected ? textPrimary : textMuted,
                          border: selected ? `1px solid ${borderCol}` : '1px solid transparent',
                        }}
                      >
                        <span>{label}</span>
                        <span className="tabular-nums text-[11.5px]" style={{ color: textMuted }}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className="flex h-8 w-full items-center gap-2 rounded-[8px] border px-2.5 sm:w-[250px]"
                  style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                >
                  <Search size={14} color={textMuted} className="shrink-0" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={language === 'ro' ? 'Caută recompensă...' : 'Search rewards...'}
                    className="w-full bg-transparent text-[13px] outline-none"
                    style={{ color: textPrimary }}
                  />
                </div>
              </div>

              {filteredRewards.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-14 text-center">
                  <Gift size={26} color={textMuted} />
                  <p className="mt-3 text-[14px] font-medium" style={{ color: textPrimary }}>
                    {t.noRewardsAvailable}
                  </p>
                  <p className="mt-1 max-w-[360px] text-[13px]" style={{ color: textMuted }}>
                    {language === 'ro'
                      ? 'Adaugă prima recompensă cu fotografie pentru a fi vizibilă utilizatorilor în aplicație.'
                      : 'Add your first reward with a photo to publish it to Blob users.'}
                  </p>
                  <Button
                    type="button"
                    variant="filled"
                    tint={GREEN}
                    size="sm"
                    icon={<Plus size={14} />}
                    onClick={openCreateModal}
                    className="mt-4"
                  >
                    {t.createReward}
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr
                        className="border-b text-[11.5px] font-semibold tracking-[0.04em] uppercase"
                        style={{ borderColor: borderCol, color: textMuted, backgroundColor: subtleBg }}
                      >
                        <th className="px-5 py-2.5">{t.rewardTitle}</th>
                        <th className="px-4 py-2.5">{t.category}</th>
                        <th className="px-4 py-2.5 text-right">{t.pointsCost}</th>
                        <th className="px-4 py-2.5 text-right">{t.totalRedemptions}</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-5 py-2.5 text-right">
                          {language === 'ro' ? 'Acțiuni' : 'Actions'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: borderCol }}>
                      {filteredRewards.map((reward) => {
                        const thumb = sanitizeImageUrl(reward.imageUrl);
                        return (
                          <tr
                            key={reward.id}
                            className="transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                            style={{ borderColor: borderCol }}
                          >
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-3">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={reward.title}
                                    referrerPolicy="no-referrer"
                                    className="h-10 w-14 shrink-0 rounded-[7px] border object-cover"
                                    style={{ borderColor: borderCol }}
                                  />
                                ) : (
                                  <div
                                    className="flex h-10 w-14 shrink-0 items-center justify-center rounded-[7px] border"
                                    style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                                  >
                                    <CategoryFallbackIcon category={reward.category} color={textMuted} />
                                  </div>
                                )}

                                <div className="min-w-0">
                                  <div
                                    className="truncate text-[13.5px] font-semibold"
                                    style={{ color: textPrimary }}
                                  >
                                    {reward.title}
                                  </div>
                                  <div
                                    className="mt-0.5 max-w-[360px] truncate text-[12px]"
                                    style={{ color: textMuted }}
                                  >
                                    {reward.description}
                                    {reward.stockLimit ? ` · Stock ${reward.stockLimit}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td
                              className="px-4 py-3 text-[12.5px] capitalize"
                              style={{ color: textMuted }}
                            >
                              {reward.category}
                            </td>

                            <td
                              className="tabular-nums px-4 py-3 text-right font-mono text-[13px] font-semibold"
                              style={{ color: isDark ? '#4ADE80' : '#16A34A' }}
                            >
                              {reward.pointsCost}
                            </td>

                            <td
                              className="tabular-nums px-4 py-3 text-right font-mono text-[13px]"
                              style={{ color: textPrimary }}
                            >
                              {reward.redemptionCount}
                            </td>

                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <Switch
                                  checked={reward.active}
                                  aria-label={reward.title}
                                  onCheckedChange={(next) =>
                                    void onUpdateReward({ ...reward, active: next })
                                  }
                                />
                                <span
                                  className="flex items-center gap-1.5 text-[12.5px] font-medium"
                                  style={{
                                    color: reward.active
                                      ? isDark
                                        ? '#4ADE80'
                                        : '#16A34A'
                                      : textMuted,
                                  }}
                                >
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{
                                      backgroundColor: reward.active ? '#16A34A' : '#9CA3AF',
                                    }}
                                  />
                                  {reward.active ? t.activeStatus : t.inactiveStatus}
                                </span>
                              </div>
                            </td>

                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(reward)}
                                  aria-label={t.editReward}
                                  className="flex h-8 w-8 items-center justify-center rounded-[7px] border transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                                  style={{ borderColor: borderCol, color: textPrimary }}
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(reward)}
                                  aria-label={t.deleteReward}
                                  className="flex h-8 w-8 items-center justify-center rounded-[7px] border text-[#DC2626] transition-colors hover:bg-red-500/10"
                                  style={{ borderColor: borderCol }}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {section === 'redemptions' && (
            <div
              className="overflow-hidden rounded-[12px] border"
              style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3"
                style={{ borderColor: borderCol }}
              >
                <h2 className="text-[14px] font-semibold" style={{ color: textPrimary }}>
                  {t.redemptionHistory}
                </h2>
                <div
                  className="flex h-8 w-full items-center gap-2 rounded-[8px] border px-2.5 sm:w-[250px]"
                  style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                >
                  <Search size={14} color={textMuted} className="shrink-0" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      language === 'ro' ? 'Caută cod sau @username...' : 'Search code or @username...'
                    }
                    className="w-full bg-transparent text-[13px] outline-none"
                    style={{ color: textPrimary }}
                  />
                </div>
              </div>

              {filteredRedemptions.length === 0 ? (
                <div className="px-6 py-12 text-center text-[13.5px]" style={{ color: textMuted }}>
                  {t.noRedemptionsYet}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr
                        className="border-b text-[11.5px] font-semibold tracking-[0.04em] uppercase"
                        style={{ borderColor: borderCol, color: textMuted, backgroundColor: subtleBg }}
                      >
                        <th className="px-5 py-2.5">{t.voucherCode}</th>
                        <th className="px-4 py-2.5">{t.rewardTitle}</th>
                        <th className="px-4 py-2.5">User</th>
                        <th className="px-4 py-2.5 text-right">{t.pointsCost}</th>
                        <th className="px-5 py-2.5 text-right">
                          {language === 'ro' ? 'Dată' : 'Date'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: borderCol }}>
                      {filteredRedemptions.map((item) => (
                        <tr key={item.id} style={{ borderColor: borderCol }}>
                          <td className="px-5 py-3">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(item.code);
                                setCopiedVoucherId(item.id);
                                window.setTimeout(() => setCopiedVoucherId(null), 1600);
                              }}
                              className="inline-flex items-center gap-1.5 font-mono text-[13px] font-semibold hover:underline"
                              style={{ color: isDark ? '#4ADE80' : '#16A34A' }}
                            >
                              <span>{item.code}</span>
                              {copiedVoucherId === item.id ? (
                                <Check size={12} />
                              ) : (
                                <Copy size={12} style={{ color: textMuted }} />
                              )}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-[13.5px] font-medium" style={{ color: textPrimary }}>
                            {item.rewardTitle}
                          </td>
                          <td className="px-4 py-3 text-[13px]" style={{ color: textMuted }}>
                            @{item.username}
                          </td>
                          <td
                            className="tabular-nums px-4 py-3 text-right font-mono text-[13px] font-semibold"
                            style={{ color: textPrimary }}
                          >
                            {item.pointsCost}
                          </td>
                          <td
                            className="tabular-nums px-5 py-3 text-right font-mono text-[12px]"
                            style={{ color: textMuted }}
                          >
                            {new Date(item.redeemedAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Create / Edit Reward Modal with Image Upload + Live Mobile Preview */}
      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editingReward ? t.editReward : t.createReward}
        size="lg"
      >
        <form onSubmit={handleSaveReward} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Form Fields */}
            <div className="flex flex-col gap-3 md:col-span-7">
              <div>
                <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                  {t.rewardTitle}
                </label>
                <Input
                  size="md"
                  value={title}
                  onValueChange={setTitle}
                  placeholder="Organic Matcha Latte"
                  maxLength={60}
                  required
                  style={{ maxWidth: '100%' }}
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                  {t.rewardDescription}
                </label>
                <Input
                  size="md"
                  value={description}
                  onValueChange={setDescription}
                  placeholder="Complimentary drink with reusable cup."
                  maxLength={120}
                  style={{ maxWidth: '100%' }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                    {t.pointsCost}
                  </label>
                  <Input
                    size="md"
                    type="number"
                    min={5}
                    max={10000}
                    value={pointsCost}
                    onValueChange={setPointsCost}
                    style={{ maxWidth: '100%' }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                    {t.stockLimit}
                  </label>
                  <Input
                    size="md"
                    type="number"
                    min={1}
                    value={stockLimit}
                    onValueChange={setStockLimit}
                    placeholder="∞"
                    style={{ maxWidth: '100%' }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                    {t.category}
                  </label>
                  <Select
                    size="md"
                    value={category}
                    onValueChange={(v) => setCategory(v as RewardCategory)}
                    items={[
                      { value: 'food', label: 'Food & Drink' },
                      { value: 'mobility', label: 'Mobility' },
                      { value: 'shopping', label: 'Zero-Waste' },
                      { value: 'eco', label: 'Eco Goods' },
                    ]}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              {/* Image Upload & URL Controls */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[12px] font-medium" style={{ color: textMuted }}>
                    {t.rewardImageLabel}
                  </label>
                  {safePreviewImage && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#DC2626] hover:underline"
                    >
                      <X size={12} />
                      <span>{t.rewardImageRemove}</span>
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleImageUpload(e)}
                />

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-[9px] border border-dashed text-[13px] font-medium transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                    style={{ borderColor: borderCol, color: textPrimary }}
                  >
                    <ImagePlus size={15} color="#16A34A" />
                    <span>{t.rewardImageUpload}</span>
                  </button>

                  <Input
                    size="sm"
                    value={imageUrl.startsWith('data:') ? '' : imageUrl}
                    onValueChange={(v) => {
                      setImageError(null);
                      setImageUrl(v);
                    }}
                    placeholder={t.rewardImageUrlPlaceholder}
                    style={{ maxWidth: '100%' }}
                  />
                </div>

                <p className="mt-1 text-[11px]" style={{ color: textMuted }}>
                  {t.rewardImageHint}
                </p>
                {imageError && (
                  <p className="mt-1 text-[12px] font-medium text-[#DC2626]">{imageError}</p>
                )}
              </div>

              <div
                className="flex items-center justify-between rounded-[10px] border px-3 py-2"
                style={{ backgroundColor: subtleBg, borderColor: borderCol }}
              >
                <span className="text-[13px] font-medium" style={{ color: textPrimary }}>
                  {t.activeStatus}
                </span>
                <Switch checked={active} onCheckedChange={setActive} />
              </div>
            </div>

            {/* Live Mobile App Card Preview */}
            <div className="flex flex-col md:col-span-5">
              <span className="mb-1.5 text-[12px] font-medium" style={{ color: textMuted }}>
                {t.rewardPreviewLabel}
              </span>
              <div
                className="flex flex-1 flex-col overflow-hidden rounded-[14px] border"
                style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
              >
                {safePreviewImage ? (
                  <img
                    src={safePreviewImage}
                    alt={title || t.rewardImageLabel}
                    referrerPolicy="no-referrer"
                    className="h-[136px] w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-[136px] w-full flex-col items-center justify-center gap-1.5"
                    style={{ backgroundColor: subtleBg }}
                  >
                    <CategoryFallbackIcon category={category} color={textMuted} />
                    <span className="text-[11.5px]" style={{ color: textMuted }}>
                      {language === 'ro' ? 'Fără imagine' : 'No image selected'}
                    </span>
                  </div>
                )}

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <div className="text-[11.5px] font-medium" style={{ color: textMuted }}>
                      {partnerName}
                      {stockLimit.trim() ? ` · ${stockLimit.trim()} left` : ''}
                    </div>
                    <div
                      className="mt-0.5 text-[14.5px] font-semibold"
                      style={{ color: textPrimary }}
                    >
                      {title.trim() || 'Organic Matcha Latte'}
                    </div>
                    <div className="mt-1 text-[12px] leading-snug" style={{ color: textMuted }}>
                      {description.trim() || 'Redeemable at partner location.'}
                    </div>
                  </div>

                  <div
                    className="mt-3 flex items-center justify-between border-t pt-2.5"
                    style={{ borderColor: borderCol }}
                  >
                    <span
                      className="tabular-nums font-mono text-[13px] font-bold"
                      style={{ color: textPrimary }}
                    >
                      {Math.max(5, Number.parseInt(pointsCost, 10) || 25)} {t.pts}
                    </span>
                    <span
                      className="rounded-[7px] px-2.5 py-1 text-[11.5px] font-semibold text-white"
                      style={{ backgroundColor: '#16A34A' }}
                    >
                      {t.redeem}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-1 flex justify-end gap-2 border-t pt-3" style={{ borderColor: borderCol }}>
            <Button type="button" variant="glass" size="md" onClick={() => setModalOpen(false)}>
              {t.cancel}
            </Button>
            <Button
              type="submit"
              variant="filled"
              tint={GREEN}
              size="md"
              loading={saving}
            >
              {t.saveReward}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t.deleteReward}
        description={t.deleteRewardConfirm}
        actions={
          <>
            <Button type="button" variant="glass" onClick={() => setDeleteTarget(null)}>
              {t.cancel}
            </Button>
            <Button
              type="button"
              destructive
              onClick={() => {
                if (deleteTarget) {
                  void onDeleteReward(deleteTarget.id);
                }
                setDeleteTarget(null);
              }}
            >
              {t.deleteReward}
            </Button>
          </>
        }
      />
    </div>
  );
}
