import { getRuntimeConfig } from '../config/runtimeConfig';
import { isNativeCapacitor } from '../utils/platform';
import type { PartnerAccount, PartnerCategory, PartnerStatus, PortalSession, Reward } from '../types';

// Portal Bearer token is held strictly in JS memory (never localStorage or sessionStorage).
let inMemoryPortalToken: string | null = null;

/**
 * Returns true on Web (same-origin Express server) or when an explicit API base URL is configured.
 * Returns false on standalone Android/iOS builds with no backend server configured.
 */
export function isBackendApiAvailable(): boolean {
  const base = getRuntimeConfig().apiBaseUrl;
  if (base) return true;
  return !isNativeCapacitor();
}

function apiUrl(path: string): string {
  const base = getRuntimeConfig().apiBaseUrl;
  return base ? `${base}${path}` : path;
}

export function getPortalAccessToken(): string | null {
  return inMemoryPortalToken;
}

export function setPortalAccessToken(token: string | null): void {
  inMemoryPortalToken = token;
}

export type AuthStatusResponse = {
  adminConfigured: boolean;
  adminSetupRequired: boolean;
  adminEmailHint?: string;
};

export type AuthSuccessResponse = {
  token: string;
  session: PortalSession;
  partner?: PartnerAccount;
};

async function parseJsonSafe<T>(res: Response): Promise<T & { error?: string }> {
  try {
    return (await res.json()) as T & { error?: string };
  } catch {
    return {} as T & { error?: string };
  }
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (inMemoryPortalToken) {
    headers.Authorization = `Bearer ${inMemoryPortalToken}`;
  }
  return headers;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const res = await fetch(apiUrl('/api/auth/status'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonSafe<AuthStatusResponse>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Could not check authentication status.');
  }
  return data;
}

export async function fetchCurrentPortalSession(): Promise<PortalSession | null> {
  const res = await fetch(apiUrl('/api/auth/me'), {
    method: 'GET',
    headers: buildAuthHeaders(),
    credentials: 'include',
  });
  if (!res.ok) {
    inMemoryPortalToken = null;
    return null;
  }
  const data = await parseJsonSafe<{ session?: PortalSession }>(res);
  return data.session ?? null;
}

export async function claimInitialAdminAccount(
  email: string,
  password: string
): Promise<AuthSuccessResponse> {
  const res = await fetch(apiUrl('/api/auth/admin/setup'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJsonSafe<AuthSuccessResponse>(res);
  if (!res.ok || !data.token || !data.session) {
    throw new Error(data.error || 'Failed to configure admin account.');
  }
  inMemoryPortalToken = data.token;
  return data;
}

export async function loginAdmin(email: string, password: string): Promise<AuthSuccessResponse> {
  const res = await fetch(apiUrl('/api/auth/admin/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJsonSafe<AuthSuccessResponse>(res);
  if (!res.ok || !data.token || !data.session) {
    throw new Error(data.error || 'Invalid credentials.');
  }
  inMemoryPortalToken = data.token;
  return data;
}

export async function registerPartnerAccount(input: {
  businessName: string;
  email: string;
  password: string;
  category: PartnerCategory;
  city: string;
}): Promise<AuthSuccessResponse> {
  const res = await fetch(apiUrl('/api/auth/partner/register'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  const data = await parseJsonSafe<AuthSuccessResponse>(res);
  if (!res.ok || !data.token || !data.session) {
    throw new Error(data.error || 'Could not create partner account.');
  }
  inMemoryPortalToken = data.token;
  return data;
}

export async function loginPartner(email: string, password: string): Promise<AuthSuccessResponse> {
  const res = await fetch(apiUrl('/api/auth/partner/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJsonSafe<AuthSuccessResponse>(res);
  if (!res.ok || !data.token || !data.session) {
    throw new Error(data.error || 'Invalid credentials.');
  }
  inMemoryPortalToken = data.token;
  return data;
}

export async function logoutPortalSession(): Promise<void> {
  const token = inMemoryPortalToken;
  inMemoryPortalToken = null;
  if (!token) return;
  try {
    await fetch(apiUrl('/api/auth/logout'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
    });
  } catch {
    // Token already cleared from memory
  }
}

export async function fetchAdminPartners(): Promise<PartnerAccount[]> {
  const res = await fetch(apiUrl('/api/admin/partners'), {
    method: 'GET',
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonSafe<{ partners?: PartnerAccount[] }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load partners.');
  }
  return Array.isArray(data.partners) ? data.partners : [];
}

export async function updateAdminPartnerStatus(
  partnerId: string,
  status: PartnerStatus
): Promise<PartnerAccount> {
  const res = await fetch(apiUrl(`/api/admin/partners/${encodeURIComponent(partnerId)}/status`), {
    method: 'PATCH',
    headers: buildAuthHeaders(),
    body: JSON.stringify({ status }),
  });
  const data = await parseJsonSafe<{ partner?: PartnerAccount }>(res);
  if (!res.ok || !data.partner) {
    throw new Error(data.error || 'Failed to update partner status.');
  }
  return data.partner;
}

export async function deleteAdminPartner(partnerId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/admin/partners/${encodeURIComponent(partnerId)}`), {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  if (!res.ok) {
    const data = await parseJsonSafe<{ error?: string }>(res);
    throw new Error(data.error || 'Failed to delete partner.');
  }
}

export async function fetchServerRewards(): Promise<Reward[]> {
  const res = await fetch(apiUrl('/api/rewards'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonSafe<{ rewards?: Reward[] }>(res);
  if (!res.ok) throw new ServerApiError(data.error || 'Failed to load rewards.', res.status);
  return Array.isArray(data.rewards) ? data.rewards : [];
}

export async function createServerReward(reward: Reward): Promise<Reward> {
  const res = await fetch(apiUrl('/api/rewards'), {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(reward),
  });
  const data = await parseJsonSafe<{ reward?: Reward; error?: string }>(res);
  if (!res.ok || !data.reward) throw new Error(data.error || 'Failed to save reward.');
  return data.reward;
}

export async function updateServerReward(reward: Reward): Promise<Reward> {
  const res = await fetch(apiUrl(`/api/rewards/${encodeURIComponent(reward.id)}`), {
    method: 'PATCH',
    credentials: 'include',
    headers: buildAuthHeaders(),
    body: JSON.stringify(reward),
  });
  const data = await parseJsonSafe<{ reward?: Reward; error?: string }>(res);
  if (!res.ok || !data.reward) throw new Error(data.error || 'Failed to update reward.');
  return data.reward;
}

export async function deleteServerReward(rewardId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/rewards/${encodeURIComponent(rewardId)}`), {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  if (!res.ok) {
    const data = await parseJsonSafe<{ error?: string }>(res);
    throw new Error(data.error || 'Failed to delete reward.');
  }
}

export async function fetchCloudKitServerStatus(): Promise<{
  ok: boolean;
  container?: string;
  environment?: string;
  error?: string;
}> {
  const res = await fetch(apiUrl('/api/cloudkit/status'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return parseJsonSafe<{
    ok: boolean;
    container?: string;
    environment?: string;
    error?: string;
  }>(res);
}

export async function syncServerRewardToCloudKit(rewardId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/cloudkit/rewards/${encodeURIComponent(rewardId)}`), {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonSafe<{ ok?: boolean; error?: string }>(res);
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to sync reward to CloudKit.');
  }
}

export class ServerApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ServerApiError';
    this.status = status;
  }
}

function createRequestTimeoutSignal(ms: number): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  return {
    signal: controller.signal,
    cleanup: () => window.clearTimeout(timer),
  };
}

export async function saveReportViaServer(input: {
  id: string;
  recordName?: string;
  lat: number;
  lng: number;
  score: number;
  title: string;
  place?: string;
  category?: string;
  timestamp: number;
  username: string;
  pointsEarned?: number;
}): Promise<{ recordName: string; environment?: string }> {
  const { signal, cleanup } = createRequestTimeoutSignal(15_000);
  try {
    const res = await fetch(apiUrl('/api/cloudkit/reports'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      recordName?: string;
      environment?: string;
      error?: string;
    }>(res);
    if (!res.ok || !data.ok || !data.recordName) {
      throw new ServerApiError(
        data.error || 'Failed to save report via CloudKit server.',
        res.status
      );
    }
    return { recordName: data.recordName, environment: data.environment };
  } finally {
    cleanup();
  }
}

export async function registerIdentityViaServer(input: {
  username: string;
  displayName: string;
  deviceUUID: string;
  deviceSignature: string;
  passwordHash?: string;
  createdAt?: number;
}): Promise<{ recordName: string; environment?: string }> {
  const { signal, cleanup } = createRequestTimeoutSignal(15_000);
  try {
    const res = await fetch(apiUrl('/api/cloudkit/identities'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    });
    const data = await parseJsonSafe<{
      ok?: boolean;
      recordName?: string;
      environment?: string;
      error?: string;
    }>(res);
    if (!res.ok || !data.ok || !data.recordName) {
      throw new ServerApiError(
        data.error || 'Failed to register username via CloudKit server.',
        res.status
      );
    }
    return { recordName: data.recordName, environment: data.environment };
  } finally {
    cleanup();
  }
}

export async function checkUsernameViaServer(
  username: string,
  ownerToken?: string | null
): Promise<
  | { status: 'available' }
  | { status: 'invalid'; reason?: string }
  | { status: 'reserved'; reason?: string }
  | { status: 'takenByOther' }
  | { status: 'ownedByCurrent'; displayName: string }
> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (ownerToken) {
    headers['X-Blob-Owner-Token'] = ownerToken;
  }
  const res = await fetch(
    apiUrl(`/api/usernames/check?username=${encodeURIComponent(username)}`),
    { method: 'GET', headers }
  );
  if (!res.ok) {
    throw new Error('Username check failed.');
  }
  return (await res.json()) as
    | { status: 'available' }
    | { status: 'invalid'; reason?: string }
    | { status: 'reserved'; reason?: string }
    | { status: 'takenByOther' }
    | { status: 'ownedByCurrent'; displayName: string };
}

export async function claimUsernameViaServer(input: {
  username: string;
  displayName: string;
  ownerToken?: string | null;
  passwordHash?: string;
  referredBy?: string;
}): Promise<{
  status: 'claimed' | 'ownedByCurrent';
  username: string;
  displayName: string;
  ownerToken?: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (input.ownerToken) {
    headers['X-Blob-Owner-Token'] = input.ownerToken;
  }
  const res = await fetch(apiUrl('/api/usernames/claim'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      username: input.username,
      displayName: input.displayName,
      passwordHash: input.passwordHash,
      referredBy: input.referredBy,
    }),
  });
  const data = await parseJsonSafe<{
    status?: 'claimed' | 'ownedByCurrent';
    username?: string;
    displayName?: string;
    ownerToken?: string;
  }>(res);
  if (!res.ok || !data.status || !data.username) {
    throw new Error(data.error || 'Could not claim username.');
  }
  return {
    status: data.status,
    username: data.username,
    displayName: data.displayName || data.username,
    ownerToken: data.ownerToken,
  };
}

export async function loginUsernameViaServer(input: {
  username: string;
  passwordHash: string;
}): Promise<{
  username: string;
  displayName: string;
  ownerToken: string;
}> {
  const res = await fetch(apiUrl('/api/usernames/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonSafe<{
    username?: string;
    displayName?: string;
    ownerToken?: string;
  }>(res);
  if (!res.ok || !data.username || !data.ownerToken) {
    throw new Error(data.error || 'Invalid username or password.');
  }
  return {
    username: data.username,
    displayName: data.displayName || data.username,
    ownerToken: data.ownerToken,
  };
}
