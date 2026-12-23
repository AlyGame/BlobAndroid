import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Gift,
  LogOut,
  Pencil,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Dialog,
  Input,
  Modal,
  SearchField,
  Select,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  Switch,
} from 'glisse';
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
};

type Section = 'rewards' | 'redemptions';

async function readAndResizeRewardPhoto(file: File): Promise<string> {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function PartnerDashboard({
  session,
  partner,
  language,
  colors,
  isDark,
  rewards,
  redemptions,
  onCreateReward,
  onUpdateReward,
  onDeleteReward,
  onSignOut,
  onBackToApp,
}: Props) {
  const t = copy[language];
  const [section, setSection] = useState<Section>('rewards');
  const [search, setSearch] = useState('');

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReward, setEditingReward] = useState<Reward | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pointsCost, setPointsCost] = useState('25');
  const [stockLimit, setStockLimit] = useState('');
  const [category, setCategory] = useState<RewardCategory>('food');
  const [active, setActive] = useState(true);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation Dialog state
  const [deleteTarget, setDeleteTarget] = useState<Reward | null>(null);

  const partnerId = session.partnerId || partner?.id || '';
  const partnerName = partner?.businessName || session.name;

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
    if (!q) return partnerRewards;
    return partnerRewards.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [partnerRewards, search]);

  const totalRedemptionsCount = useMemo(
    () =>
      partnerRewards.reduce((acc, r) => acc + r.redemptionCount, 0),
    [partnerRewards]
  );

  const totalPointsRedeemed = useMemo(
    () =>
      partnerRewards.reduce((acc, r) => acc + r.redemptionCount * r.pointsCost, 0),
    [partnerRewards]
  );

  const openCreateModal = () => {
    setEditingReward(null);
    setTitle('');
    setDescription('');
    setPointsCost('25');
    setStockLimit('');
    setCategory('food');
    setActive(true);
    setPhotoDataUrl('');
    setModalOpen(true);
  };

  const openEditModal = (reward: Reward) => {
    setEditingReward(reward);
    setTitle(reward.title);
    setDescription(reward.description);
    setPointsCost(String(reward.pointsCost));
    setStockLimit(reward.stockLimit ? String(reward.stockLimit) : '');
    setCategory(reward.category);
    setActive(reward.active);
    setPhotoDataUrl(reward.photoDataUrl || reward.photoUrl || '');
    setModalOpen(true);
  };

  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const cost = Math.max(5, Number.parseInt(pointsCost, 10) || 20);
    const parsedStock = stockLimit.trim()
      ? Math.max(1, Number.parseInt(stockLimit, 10) || 1)
      : undefined;

    setSaving(true);
    try {
      if (editingReward) {
        await onUpdateReward({
          ...editingReward,
          title: title.trim(),
          description: description.trim(),
          pointsCost: cost,
          stockLimit: parsedStock,
          category,
          active,
          photoDataUrl: photoDataUrl || undefined,
        });
      } else {
        await onCreateReward({
          partnerId,
          partnerName,
          title: title.trim(),
          description: description.trim() || 'Redeemable at partner location.',
          pointsCost: cost,
          stockLimit: parsedStock,
          category,
          active,
          photoDataUrl: photoDataUrl || undefined,
        });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="min-h-full w-full"
      style={{ backgroundColor: colors.bg, color: colors.text }}
    >
      <SidebarProvider defaultOpen>
        <Sidebar value={section} onValueChange={(v) => setSection(v as Section)}>
          <SidebarHeader>
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <img
                src={getAssetUrl('assets/blob-logo.png')}
                alt="Blob"
                className="h-7 w-7 rounded-[8px] object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-bold" style={{ color: colors.text }}>
                  {partnerName}
                </div>
                <div className="truncate text-[11.5px]" style={{ color: colors.secondary }}>
                  {t.partnerRole}
                </div>
              </div>
            </div>
          </SidebarHeader>

          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>{t.partnerOverview}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      value="rewards"
                      isActive={section === 'rewards'}
                      onClick={() => setSection('rewards')}
                    >
                      <Gift size={16} />
                      <span>{t.rewardsTitle}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      value="redemptions"
                      isActive={section === 'redemptions'}
                      onClick={() => setSection('redemptions')}
                    >
                      <Receipt size={16} />
                      <span>{t.redemptionHistory}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter>
            <div className="flex flex-col gap-1.5">
              <Button
                type="button"
                variant="glass"
                size="sm"
                icon={<ArrowLeft size={14} />}
                onClick={onBackToApp}
                className="w-full !justify-start whitespace-nowrap"
              >
                {t.backToApp}
              </Button>
              <Button
                type="button"
                destructive
                size="sm"
                icon={<LogOut size={14} />}
                onClick={onSignOut}
                className="w-full !justify-start whitespace-nowrap"
              >
                {t.signOut}
              </Button>
            </div>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset>
          {/* Top Bar */}
          <header
            className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b px-6 py-3.5 backdrop-blur-xl"
            style={{
              backgroundColor: colors.nav,
              borderColor: colors.border,
            }}
          >
            <div className="flex items-center gap-3">
              <SidebarTrigger />
              <div>
                <h1 className="text-[18px] font-bold tracking-[-0.3px]" style={{ color: colors.text }}>
                  {section === 'rewards' ? t.rewardsTitle : t.redemptionHistory}
                </h1>
                <p className="text-[12.5px]" style={{ color: colors.secondary }}>
                  {partnerName} · {partner?.city || 'Romania'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Button
                type="button"
                variant="filled"
                tint={GREEN}
                size="md"
                icon={<Plus size={16} />}
                onClick={openCreateModal}
                className="whitespace-nowrap"
              >
                {t.createReward}
              </Button>
            </div>
          </header>

          <main className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 p-6">
            {/* 4-Column KPI Strip */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                [t.totalRewards, partnerRewards.length],
                [t.activeOffers, partnerRewards.filter((r) => r.active).length],
                [t.totalRedemptions, totalRedemptionsCount],
                [t.pointsRedeemed, totalPointsRedeemed],
              ].map(([label, val]) => (
                <div
                  key={String(label)}
                  className="rounded-[18px] border p-4"
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                >
                  <div className="text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                    {label}
                  </div>
                  <div
                    className="tabular-nums mt-1.5 text-[28px] leading-none font-bold tracking-[-0.5px]"
                    style={{ color: colors.text }}
                  >
                    {val}
                  </div>
                </div>
              ))}
            </div>

            {section === 'rewards' && (
              <div
                className="overflow-hidden rounded-[20px] border"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
                  style={{ borderColor: colors.border }}
                >
                  <h2 className="text-[15.5px] font-semibold" style={{ color: colors.text }}>
                    {t.rewardsTitle}
                  </h2>
                  <SearchField
                    size="md"
                    value={search}
                    onValueChange={setSearch}
                    placeholder={language === 'ro' ? 'Caută recompense...' : 'Search rewards...'}
                    style={{ maxWidth: 280 }}
                  />
                </div>

                {filteredRewards.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-[14.5px]" style={{ color: colors.secondary }}>
                      {t.noRewardsAvailable}
                    </p>
                    <Button
                      type="button"
                      variant="filled"
                      tint={GREEN}
                      size="md"
                      icon={<Plus size={15} />}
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
                          className="border-b text-[12px] font-semibold"
                          style={{
                            borderColor: colors.border,
                            color: colors.secondary,
                          }}
                        >
                          <th className="px-5 py-3">{t.rewardTitle}</th>
                          <th className="px-4 py-3 text-right">{t.pointsCost}</th>
                          <th className="px-4 py-3 text-right">{t.totalRedemptions}</th>
                          <th className="px-4 py-3">{t.activeStatus}</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: colors.border }}>
                        {filteredRewards.map((reward) => (
                          <tr
                            key={reward.id}
                            className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                            style={{ borderColor: colors.border }}
                          >
                            <td className="px-5 py-3.5">
                              <div className="text-[14.5px] font-semibold" style={{ color: colors.text }}>
                                {reward.title}
                              </div>
                              <div className="mt-0.5 text-[12.5px]" style={{ color: colors.secondary }}>
                                {reward.description}
                                {reward.stockLimit ? ` · Limit: ${reward.stockLimit}` : ''}
                              </div>
                            </td>
                            <td
                              className="tabular-nums px-4 py-3.5 text-right text-[14px] font-semibold"
                              style={{ color: GREEN }}
                            >
                              {reward.pointsCost}
                            </td>
                            <td
                              className="tabular-nums px-4 py-3.5 text-right text-[14px]"
                              style={{ color: colors.text }}
                            >
                              {reward.redemptionCount}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <Switch
                                  checked={reward.active}
                                  aria-label={reward.title}
                                  onCheckedChange={(next) =>
                                    void onUpdateReward({ ...reward, active: next })
                                  }
                                />
                                <span
                                  className="text-[12.5px] font-medium"
                                  style={{ color: reward.active ? GREEN : colors.secondary }}
                                >
                                  {reward.active ? t.activeStatus : t.inactiveStatus}
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="glass"
                                  size="sm"
                                  icon={<Pencil size={13} />}
                                  aria-label={t.editReward}
                                  onClick={() => openEditModal(reward)}
                                />
                                <Button
                                  type="button"
                                  destructive
                                  size="sm"
                                  icon={<Trash2 size={13} />}
                                  aria-label={t.deleteReward}
                                  onClick={() => setDeleteTarget(reward)}
                                />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {section === 'redemptions' && (
              <div
                className="overflow-hidden rounded-[20px] border"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div
                  className="border-b px-5 py-3.5"
                  style={{ borderColor: colors.border }}
                >
                  <h2 className="text-[15.5px] font-semibold" style={{ color: colors.text }}>
                    {t.redemptionHistory}
                  </h2>
                </div>

                {partnerRedemptions.length === 0 ? (
                  <div className="px-6 py-12 text-center text-[14.5px]" style={{ color: colors.secondary }}>
                    {t.noRedemptionsYet}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr
                          className="border-b text-[12px] font-semibold"
                          style={{
                            borderColor: colors.border,
                            color: colors.secondary,
                          }}
                        >
                          <th className="px-5 py-3">{t.voucherCode}</th>
                          <th className="px-4 py-3">{t.rewardTitle}</th>
                          <th className="px-4 py-3">User</th>
                          <th className="px-4 py-3 text-right">{t.pointsCost}</th>
                          <th className="px-5 py-3 text-right">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: colors.border }}>
                        {partnerRedemptions.map((item) => (
                          <tr key={item.id} style={{ borderColor: colors.border }}>
                            <td className="px-5 py-3.5 font-mono text-[13px] font-bold" style={{ color: GREEN }}>
                              {item.code}
                            </td>
                            <td className="px-4 py-3.5 text-[14px] font-medium" style={{ color: colors.text }}>
                              {item.rewardTitle}
                            </td>
                            <td className="px-4 py-3.5 text-[13.5px]" style={{ color: colors.secondary }}>
                              @{item.username}
                            </td>
                            <td className="tabular-nums px-4 py-3.5 text-right text-[14px] font-semibold" style={{ color: colors.text }}>
                              {item.pointsCost}
                            </td>
                            <td className="tabular-nums px-5 py-3.5 text-right text-[13px]" style={{ color: colors.secondary }}>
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
        </SidebarInset>
      </SidebarProvider>

      {/* Create / Edit Reward Glisse Modal */}
      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editingReward ? t.editReward : t.createReward}
        size="lg"
      >
        <form onSubmit={handleSaveReward} className="flex flex-col gap-3.5">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
              {t.rewardTitle}
            </label>
            <Input
              size="lg"
              value={title}
              onValueChange={setTitle}
              placeholder="Organic Matcha Latte"
              maxLength={60}
              required
              style={{ maxWidth: '100%' }}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
              {t.rewardDescription}
            </label>
            <Input
              size="lg"
              value={description}
              onValueChange={setDescription}
              placeholder="Complimentary drink with reusable cup."
              maxLength={120}
              style={{ maxWidth: '100%' }}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
              {language === 'ro' ? 'Poză ofertă' : 'Reward photo'}
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block w-full rounded-[12px] border px-3 py-2 text-[13px]"
              style={{
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: isDark ? '#242426' : '#FFFFFF',
              }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                void readAndResizeRewardPhoto(file)
                  .then(setPhotoDataUrl)
                  .catch(() => setPhotoDataUrl(''));
              }}
            />
            {photoDataUrl && (
              <img
                src={photoDataUrl}
                alt={title || 'Reward'}
                className="mt-2 h-[140px] w-full rounded-[14px] object-cover"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                {t.pointsCost}
              </label>
              <Input
                size="lg"
                type="number"
                min={5}
                max={10000}
                value={pointsCost}
                onValueChange={setPointsCost}
                style={{ maxWidth: '100%' }}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                {t.stockLimit}
              </label>
              <Input
                size="lg"
                type="number"
                min={1}
                value={stockLimit}
                onValueChange={setStockLimit}
                placeholder="∞"
                style={{ maxWidth: '100%' }}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                {t.category}
              </label>
              <Select
                size="lg"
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

          <div
            className="flex items-center justify-between rounded-[14px] px-3.5 py-2.5"
            style={{
              backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(120,120,128,0.08)',
            }}
          >
            <span className="text-[14px] font-medium" style={{ color: colors.text }}>
              {t.activeStatus}
            </span>
            <Switch checked={active} onCheckedChange={setActive} />
          </div>

          <div className="mt-2 flex justify-end gap-2.5">
            <Button type="button" variant="glass" size="lg" onClick={() => setModalOpen(false)}>
              {t.cancel}
            </Button>
            <Button
              type="submit"
              variant="filled"
              tint={GREEN}
              size="lg"
              loading={saving}
            >
              {t.saveReward}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Glisse Dialog */}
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
