import React, { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Eye, EyeOff, Lock, Mail, MapPin, ShieldCheck } from 'lucide-react';
import { Button, Glass, Input, SegmentedControl, Select } from 'glisse';
import { copy, GREEN } from '../copy';
import type {
  Language,
  PartnerAccount,
  PartnerCategory,
  PortalSession,
  ThemeColors,
} from '../types';
import {
  claimInitialAdminAccount,
  fetchAuthStatus,
  loginAdmin,
  loginPartner,
  registerPartnerAccount,
} from '../services/authApi';
import { getAssetUrl } from '../utils/platform';

type Props = {
  language: Language;
  colors: ThemeColors;
  isDark: boolean;
  onBackToApp: () => void;
  onAuthenticated: (session: PortalSession, partner?: PartnerAccount) => void;
};

export function PortalAuthView({
  language,
  colors,
  isDark,
  onBackToApp,
  onAuthenticated,
}: Props) {
  const t = copy[language];

  const [role, setRole] = useState<'partner' | 'admin'>('partner');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');

  // Shared / Partner fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Partner Sign Up fields
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('Bucharest');
  const [category, setCategory] = useState<PartnerCategory>('cafe');

  // Server admin setup state (first-run claim flow when BLOB_ADMIN_PASSWORD is unset)
  const [adminSetupRequired, setAdminSetupRequired] = useState<boolean | null>(null);
  const [adminEmailHint, setAdminEmailHint] = useState<string>('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAuthStatus()
      .then((status) => {
        if (cancelled) return;
        setAdminSetupRequired(Boolean(status.adminSetupRequired));
        if (status.adminEmailHint) {
          setAdminEmailHint(status.adminEmailHint);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAdminSetupRequired(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
      if (password.length < 8) {
        setError(
          language === 'ro'
            ? 'Parola trebuie să aibă cel puțin 8 caractere.'
            : 'Password must be at least 8 characters.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(t.passwordMismatch);
        return;
      }

      setSubmitting(true);
      try {
        const res = await registerPartnerAccount({
          businessName: businessName.trim(),
          email: cleanEmail,
          password,
          category,
          city: city.trim() || 'Bucharest',
        });
        onAuthenticated(res.session, res.partner);
      } catch (err) {
        setError(err instanceof Error ? err.message : t.invalidCredentials);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginPartner(cleanEmail, password);
      onAuthenticated(res.session, res.partner);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.invalidCredentials);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(t.invalidCredentials);
      return;
    }

    if (adminSetupRequired) {
      if (password.length < 8) {
        setError(
          language === 'ro'
            ? 'Parola de administrator trebuie să aibă cel puțin 8 caractere.'
            : 'Admin password must be at least 8 characters.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(t.passwordMismatch);
        return;
      }

      setSubmitting(true);
      try {
        const res = await claimInitialAdminAccount(cleanEmail, password);
        setAdminSetupRequired(false);
        onAuthenticated(res.session);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to configure admin account.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginAdmin(cleanEmail, password);
      onAuthenticated(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.invalidCredentials);
    } finally {
      setSubmitting(false);
    }
  };

  const showConfirmField =
    (role === 'partner' && authMode === 'signup') || (role === 'admin' && adminSetupRequired === true);

  return (
    <div
      className="flex min-h-full w-full flex-col overflow-y-auto"
      style={{ backgroundColor: colors.bg, color: colors.text }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-20 flex items-center justify-between gap-8 border-b px-6 py-3.5 backdrop-blur-xl"
        style={{
          backgroundColor: colors.nav,
          borderColor: colors.border,
        }}
      >
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <img
            src={getAssetUrl('assets/blob-logo.png')}
            alt="Blob"
            className="h-8 w-8 rounded-[9px] object-cover shadow-sm"
          />
          <span className="text-[17px] font-bold tracking-[-0.3px]">{t.portalTitle}</span>
        </div>

        <Button
          type="button"
          variant="glass"
          size="md"
          icon={<ArrowLeft size={16} />}
          onClick={onBackToApp}
          className="shrink-0 whitespace-nowrap"
        >
          {t.backToApp}
        </Button>
      </header>

      {/* Main Centered Portal Auth Card */}
      <div className="mx-auto flex w-full max-w-[1040px] flex-1 items-center justify-center px-6 py-10">
        <div className="grid w-full grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Left Narrative Column */}
          <div className="flex flex-col justify-center lg:col-span-5">
            <h1
              className="text-[34px] leading-[1.12] font-bold tracking-[-0.8px] text-balance"
              style={{ color: colors.text }}
            >
              {t.portalTitle}
            </h1>
            <p
              className="mt-3 max-w-[38ch] text-[15px] leading-[1.55]"
              style={{ color: colors.secondary }}
            >
              {t.portalSubtitle}
            </p>

            <div className="mt-8 flex flex-col gap-4 border-t pt-6" style={{ borderColor: colors.border }}>
              <div>
                <div className="text-[14px] font-semibold" style={{ color: colors.text }}>
                  {t.partnerRole}
                </div>
                <p className="mt-0.5 text-[13.5px]" style={{ color: colors.secondary }}>
                  {language === 'ro'
                    ? 'Creează și administrează recompense eco pentru comunitatea Blob și urmărește revendicările în timp real.'
                    : 'Create and manage eco rewards for Blob users and monitor redemptions in real time.'}
                </p>
              </div>
              <div>
                <div className="text-[14px] font-semibold" style={{ color: colors.text }}>
                  {t.adminRole}
                </div>
                <p className="mt-0.5 text-[13.5px]" style={{ color: colors.secondary }}>
                  {language === 'ro'
                    ? 'Monitorizează harta cu zonele raportate, marchează zonele curățate și gestionează partenerii.'
                    : 'Inspect reported waste zones on the map, mark areas cleaned, and govern partner accounts.'}
                </p>
              </div>
            </div>
          </div>

          {/* Right Auth Form Glass Card */}
          <div className="lg:col-span-7">
            <Glass
              variant="regular"
              className="w-full rounded-[26px] p-6 sm:p-8"
              style={{
                backgroundColor: isDark ? 'rgba(28, 28, 30, 0.88)' : 'rgba(255, 255, 255, 0.88)',
              }}
            >
              {/* Role & Auth Mode SegmentedControls */}
              <div className="flex flex-col gap-3.5">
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
                    setConfirmPassword('');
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
                      setConfirmPassword('');
                      setError(null);
                    }}
                    items={[
                      { value: 'signin', label: t.signIn },
                      { value: 'signup', label: t.signUp },
                    ]}
                  />
                )}
              </div>

              {role === 'admin' && adminSetupRequired === true && (
                <p
                  className="mt-4 rounded-[12px] border px-3.5 py-2.5 text-[13px] leading-[1.45]"
                  style={{
                    color: colors.text,
                    borderColor: 'rgba(40, 205, 65, 0.35)',
                    backgroundColor: 'rgba(40, 205, 65, 0.08)',
                  }}
                >
                  {language === 'ro'
                    ? 'Configurare inițială administrator: setează adresa de email și o parolă puternică (min. 8 caractere). După salvare, acest formular se blochează automat.'
                    : 'First-run admin setup: choose the administrator email and a strong password (min. 8 characters). This setup locks permanently once claimed.'}
                </p>
              )}

              <form
                onSubmit={role === 'partner' ? handlePartnerSubmit : handleAdminSubmit}
                className="mt-6 flex flex-col gap-3.5"
              >
                {role === 'partner' && authMode === 'signup' && (
                  <>
                    <div>
                      <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                        {t.businessName}
                      </label>
                      <Input
                        size="lg"
                        icon={<Building2 size={16} />}
                        value={businessName}
                        onValueChange={setBusinessName}
                        placeholder="Green Bean Roastery"
                        maxLength={48}
                        style={{ maxWidth: '100%' }}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                          {t.category}
                        </label>
                        <Select
                          size="lg"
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
                        <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                          {t.city}
                        </label>
                        <Input
                          size="lg"
                          icon={<MapPin size={16} />}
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
                  <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                    {t.email}
                  </label>
                  <Input
                    size="lg"
                    type="email"
                    icon={<Mail size={16} />}
                    value={email}
                    onValueChange={setEmail}
                    placeholder={
                      role === 'admin'
                        ? adminEmailHint || 'admin@yourdomain.com'
                        : 'partner@business.com'
                    }
                    autoComplete="email"
                    style={{ maxWidth: '100%' }}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                    {t.password}
                  </label>
                  <Input
                    size="lg"
                    type={showPassword ? 'text' : 'password'}
                    icon={<Lock size={16} />}
                    value={password}
                    onValueChange={setPassword}
                    placeholder="••••••••"
                    autoComplete={showConfirmField ? 'new-password' : 'current-password'}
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

                {showConfirmField && (
                  <div>
                    <label className="mb-1.5 block text-[12.5px] font-medium" style={{ color: colors.secondary }}>
                      {t.confirmPasswordPlaceholder}
                    </label>
                    <Input
                      size="lg"
                      type={showPassword ? 'text' : 'password'}
                      icon={<Lock size={16} />}
                      value={confirmPassword}
                      onValueChange={setConfirmPassword}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      style={{ maxWidth: '100%' }}
                    />
                  </div>
                )}

                {error && (
                  <p className="shake-error text-[13.5px] font-medium text-[#FF3B30]">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="filled"
                  tint={GREEN}
                  size="lg"
                  loading={submitting}
                  icon={role === 'admin' ? <ShieldCheck size={17} /> : undefined}
                  className="mt-2 w-full !h-[48px] !text-[15px] font-semibold"
                >
                  {role === 'admin'
                    ? adminSetupRequired
                      ? language === 'ro'
                        ? 'Configurează cont Admin'
                        : 'Set Up Admin Account'
                      : t.signInAdmin
                    : authMode === 'signup'
                      ? t.createPartnerAccount
                      : t.signInPartner}
                </Button>
              </form>
            </Glass>
          </div>
        </div>
      </div>
    </div>
  );
}
