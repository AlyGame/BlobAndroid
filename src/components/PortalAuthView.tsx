import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { Button, Input, SegmentedControl, Select } from 'glisse';
import { copy, GREEN } from '../copy';
import type {
  Language,
  PartnerAccount,
  PartnerCategory,
  PortalSession,
  ThemeColors,
} from '../types';
import {
  DEMO_ADMIN_EMAIL,
  DEMO_PARTNER_EMAIL,
  hashPassword,
  verifyAdminCredentials,
  verifyPartnerCredentials,
} from '../services/cloudkit';
import { getAssetUrl } from '../utils/platform';

type Props = {
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  partners: PartnerAccount[];
  onBackToApp: () => void;
  onAuthenticated: (session: PortalSession) => void;
  onRegisterPartner: (partner: PartnerAccount) => Promise<void>;
  onToggleTheme?: () => void;
};

export function PortalAuthView({
  language,
  isDark,
  partners,
  onBackToApp,
  onAuthenticated,
  onRegisterPartner,
  onToggleTheme,
}: Props) {
  const t = copy[language];

  const [role, setRole] = useState<'partner' | 'admin'>('partner');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');

  // Shared / Partner fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Partner Sign Up fields
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('Bucharest');
  const [category, setCategory] = useState<PartnerCategory>('cafe');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const surfaceBg = isDark ? '#13161B' : '#FFFFFF';
  const canvasBg = isDark ? '#0B0D10' : '#F6F7F9';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.08)' : '#E5E7EB';
  const textPrimary = isDark ? '#F3F4F6' : '#0F172A';
  const textMuted = isDark ? '#9CA3AF' : '#64748B';

  const handlePartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(t.invalidCredentials);
      return;
    }

    if (authMode === 'signup') {
      if (businessName.trim().length < 2) {
        setError(t.nameShort);
        return;
      }
      if (password.length < 6) {
        setError(t.passwordShort);
        return;
      }
      if (partners.some((p) => p.email.toLowerCase() === cleanEmail)) {
        setError(t.emailExists);
        return;
      }

      setSubmitting(true);
      try {
        const pwHash = await hashPassword(password);
        const newPartner: PartnerAccount = {
          id: `partner-${Date.now()}`,
          businessName: businessName.trim(),
          email: cleanEmail,
          passwordHash: pwHash,
          category,
          city: city.trim() || 'Bucharest',
          status: 'active',
          createdAt: Date.now(),
        };
        await onRegisterPartner(newPartner);
        onAuthenticated({
          role: 'partner',
          email: newPartner.email,
          name: newPartner.businessName,
          partnerId: newPartner.id,
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Partner Sign In
    setSubmitting(true);
    try {
      const partner = await verifyPartnerCredentials(cleanEmail, password, partners);
      if (!partner) {
        setError(t.invalidCredentials);
        return;
      }
      if (partner.status === 'suspended') {
        setError(t.accountSuspended);
        return;
      }
      onAuthenticated({
        role: 'partner',
        email: partner.email,
        name: partner.businessName,
        partnerId: partner.id,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const ok = await verifyAdminCredentials(email, password);
      if (!ok) {
        setError(t.invalidCredentials);
        return;
      }
      onAuthenticated({
        role: 'admin',
        email: email.trim().toLowerCase(),
        name: 'Blob Super Admin',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="flex min-h-full w-full flex-col overflow-y-auto"
      style={{ backgroundColor: canvasBg, color: textPrimary }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-20 flex h-[56px] items-center justify-between gap-6 border-b px-6"
        style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
      >
        <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
          <img
            src={getAssetUrl('assets/blob-logo.png')}
            alt="Blob"
            className="h-7 w-7 rounded-[7px] object-cover"
          />
          <span className="text-[15px] font-bold tracking-[-0.2px]">{t.portalTitle}</span>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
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
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-medium whitespace-nowrap transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
            style={{ borderColor: borderCol, color: textPrimary }}
          >
            <ArrowLeft size={14} />
            <span>{t.backToApp}</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="mx-auto flex w-full max-w-[1040px] flex-1 items-center justify-center px-6 py-10">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left Narrative Column */}
          <div className="flex flex-col justify-center lg:col-span-5">
            <div
              className="text-[11.5px] font-semibold tracking-[0.06em] uppercase"
              style={{ color: isDark ? '#4ADE80' : '#16A34A' }}
            >
              Blob Operations & Rewards
            </div>
            <h1
              className="mt-2 text-[32px] leading-[1.12] font-bold tracking-[-0.03em] text-balance"
              style={{ color: textPrimary }}
            >
              {t.portalTitle}
            </h1>
            <p
              className="mt-3 max-w-[38ch] text-[14.5px] leading-[1.6]"
              style={{ color: textMuted }}
            >
              {t.portalSubtitle}
            </p>

            <div className="mt-8 flex flex-col divide-y border-t border-b" style={{ borderColor: borderCol }}>
              <div className="py-4" style={{ borderColor: borderCol }}>
                <div className="text-[13.5px] font-semibold" style={{ color: textPrimary }}>
                  {t.partnerRole}
                </div>
                <p className="mt-1 text-[13px] leading-relaxed" style={{ color: textMuted }}>
                  {language === 'ro'
                    ? 'Publică recompense cu fotografii, gestionează stocul și verifică voucherele revendicate.'
                    : 'Publish photo-backed rewards, manage stock limits, and track redeemed vouchers.'}
                </p>
              </div>
              <div className="py-4" style={{ borderColor: borderCol }}>
                <div className="text-[13.5px] font-semibold" style={{ color: textPrimary }}>
                  {t.adminRole}
                </div>
                <p className="mt-1 text-[13px] leading-relaxed" style={{ color: textMuted }}>
                  {language === 'ro'
                    ? 'Monitorizează zonele raportate pe hartă, actualizează statusul curățeniei și administrează partenerii.'
                    : 'Inspect reported zones on the map, update cleanup statuses, and govern partner accounts.'}
                </p>
              </div>
            </div>
          </div>

          {/* Right Single-Elevation Auth Card */}
          <div className="lg:col-span-7">
            <div
              className="w-full rounded-[14px] border p-6 sm:p-8"
              style={{ backgroundColor: surfaceBg, borderColor: borderCol }}
            >
              <div className="flex flex-col gap-3">
                <SegmentedControl
                  size="lg"
                  className="blob-full-segmented"
                  value={role}
                  onValueChange={(v) => {
                    const nextRole = v as 'partner' | 'admin';
                    if (nextRole === role) return;
                    setRole(nextRole);
                    setAuthMode('signin');
                    setEmail('');
                    setPassword('');
                    setShowPassword(false);
                    setError(null);
                  }}
                  items={[
                    { value: 'partner', label: t.partnerRole },
                    { value: 'admin', label: t.adminRole },
                  ]}
                />

                {role === 'partner' && (
                  <SegmentedControl
                    size="md"
                    className="blob-full-segmented"
                    value={authMode}
                    onValueChange={(v) => {
                      const nextMode = v as 'signin' | 'signup';
                      if (nextMode === authMode) return;
                      setAuthMode(nextMode);
                      setError(null);
                    }}
                    items={[
                      { value: 'signin', label: t.signIn },
                      { value: 'signup', label: t.signUp },
                    ]}
                  />
                )}
              </div>

              <form
                onSubmit={role === 'partner' ? handlePartnerSubmit : handleAdminSubmit}
                className="mt-6 flex flex-col gap-3.5"
              >
                {role === 'partner' && authMode === 'signup' && (
                  <>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                        {t.businessName}
                      </label>
                      <Input
                        size="md"
                        icon={<Building2 size={15} />}
                        value={businessName}
                        onValueChange={setBusinessName}
                        placeholder="Green Bean Roastery"
                        maxLength={48}
                        style={{ maxWidth: '100%' }}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                          {t.category}
                        </label>
                        <Select
                          size="md"
                          value={category}
                          onValueChange={(v) => setCategory(v as PartnerCategory)}
                          items={[
                            { value: 'cafe', label: 'Cafe & Food' },
                            { value: 'mobility', label: 'Mobility' },
                            { value: 'retail', label: 'Zero-Waste Retail' },
                            { value: 'wellness', label: 'Wellness' },
                            { value: 'services', label: 'Services' },
                          ]}
                          style={{ width: '100%' }}
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                          {t.city}
                        </label>
                        <Input
                          size="md"
                          icon={<MapPin size={15} />}
                          value={city}
                          onValueChange={setCity}
                          placeholder="Bucharest"
                          maxLength={32}
                          style={{ maxWidth: '100%' }}
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                    {t.email}
                  </label>
                  <Input
                    size="md"
                    type="email"
                    icon={<Mail size={15} />}
                    value={email}
                    onValueChange={setEmail}
                    placeholder={role === 'admin' ? DEMO_ADMIN_EMAIL : DEMO_PARTNER_EMAIL}
                    autoComplete="email"
                    style={{ maxWidth: '100%' }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[12px] font-medium" style={{ color: textMuted }}>
                    {t.password}
                  </label>
                  <Input
                    size="md"
                    type={showPassword ? 'text' : 'password'}
                    icon={<Lock size={15} />}
                    value={password}
                    onValueChange={setPassword}
                    placeholder="••••••••"
                    autoComplete={
                      role === 'partner' && authMode === 'signup'
                        ? 'new-password'
                        : 'current-password'
                    }
                    trailing={
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="flex h-7 w-7 items-center justify-center rounded-full opacity-70 hover:opacity-100"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    }
                    style={{ maxWidth: '100%' }}
                  />
                </div>

                {error && (
                  <p className="shake-error text-[13px] font-medium text-[#DC2626]">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="filled"
                  tint={GREEN}
                  size="lg"
                  loading={submitting}
                  icon={role === 'admin' ? <ShieldCheck size={16} /> : undefined}
                  className="mt-1 w-full !h-[44px] !text-[14.5px] font-semibold"
                >
                  {role === 'admin'
                    ? t.signInAdmin
                    : authMode === 'signup'
                      ? t.createPartnerAccount
                      : t.signInPartner}
                </Button>

                {(role === 'admin' || authMode === 'signin') && (
                  <div
                    className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[12px]"
                    style={{ borderColor: borderCol, color: textMuted }}
                  >
                    <span className="truncate font-mono">
                      {role === 'admin'
                        ? `${DEMO_ADMIN_EMAIL} · admin123`
                        : `${DEMO_PARTNER_EMAIL} · partner123`}
                    </span>
                    <button
                      type="button"
                      className="shrink-0 whitespace-nowrap font-semibold hover:underline"
                      style={{ color: isDark ? '#4ADE80' : '#16A34A' }}
                      onClick={() => {
                        setError(null);
                        if (role === 'admin') {
                          setEmail(DEMO_ADMIN_EMAIL);
                          setPassword('admin123');
                        } else {
                          setEmail(DEMO_PARTNER_EMAIL);
                          setPassword('partner123');
                        }
                      }}
                    >
                      {role === 'admin' ? t.demoAdminFill : t.demoPartnerFill}
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
