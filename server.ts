import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import express, { type NextFunction, type Request, type Response } from 'express';

const scryptAsync = promisify(crypto.scrypt);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Admin configuration loaded strictly from server environment variables.
// When BLOB_ADMIN_PASSWORD is set, it always overrides any claimed fallback hash.
const ENV_ADMIN_EMAIL = (process.env.BLOB_ADMIN_EMAIL || 'proiect.blob@gmail.com')
  .trim()
  .toLowerCase();
const ENV_ADMIN_PASSWORD = (process.env.BLOB_ADMIN_PASSWORD || '').trim();
const CLOUDKIT_CONTAINER =
  (process.env.CLOUDKIT_CONTAINER || 'iCloud.com.sebastian.blob').trim();
const CLOUDKIT_ENV =
  (process.env.CLOUDKIT_ENV || 'production').trim() === 'development'
    ? 'development'
    : 'production';
const CLOUDKIT_KEY_ID =
  (process.env.CLOUDKIT_KEY_ID || 'c251eaf84e0247efbb396ab0dadeac8b6570eede05cd9a539aeb8b104448e33e').trim();
const CLOUDKIT_PEM_PATH = path.resolve(
  (process.env.CLOUDKIT_PEM_PATH || path.join(process.cwd(), 'eckey.pem')).trim()
);
const CLOUDKIT_PRIVATE_KEY_ENV = (process.env.CLOUDKIT_PRIVATE_KEY || '').trim();
void (process.env.CLOUDKIT_TEAM_ID || '');

// Ephemeral fallback signing secret if unset (not persisted or placed in .env.example).
const SESSION_SECRET_FILE = path.join(process.cwd(), '.data', '.session-secret');
function getOrCreateSessionSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  try {
    fs.mkdirSync(path.dirname(SESSION_SECRET_FILE), { recursive: true, mode: 0o700 });
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const stored = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (stored) return stored;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}
const _SESSION_SIGNING_SECRET = getOrCreateSessionSigningSecret();

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 15;

type PartnerCategory = 'cafe' | 'mobility' | 'retail' | 'wellness' | 'services';
type PartnerStatus = 'active' | 'pending' | 'suspended';

type StoredPartner = {
  id: string;
  businessName: string;
  email: string;
  passwordHash: string;
  category: PartnerCategory;
  city: string;
  status: PartnerStatus;
  createdAt: number;
};

type PublicPartner = Omit<StoredPartner, 'passwordHash'>;

type StoredReward = {
  id: string;
  partnerId: string;
  partnerName: string;
  title: string;
  description: string;
  pointsCost: number;
  category: 'food' | 'mobility' | 'shopping' | 'eco';
  active: boolean;
  stockLimit?: number;
  photoDataUrl?: string;
  redemptionCount: number;
  createdAt: number;
};

type StoredUsername = {
  username: string;
  displayName: string;
  ownerTokenHash: string;
  ownerTokenHashes?: string[];
  passwordHash?: string;
  createdAt: number;
  updatedAt: number;
  referredBy?: string;
};

type AuthStoreData = {
  adminEmail: string | null;
  adminPasswordHash: string | null;
  adminClaimedAt: number | null;
  partners: StoredPartner[];
  rewards: StoredReward[];
  usernames: Record<string, StoredUsername>;
};

type SessionRecord = {
  tokenHash: string;
  role: 'admin' | 'partner';
  email: string;
  name: string;
  partnerId?: string;
  createdAt: number;
  expiresAt: number;
};

const STORE_DIR = path.join(process.cwd(), '.data');
const STORE_PATH = path.join(STORE_DIR, 'blob-auth-store.json');

const SEEDED_PUBLIC_PARTNERS: StoredPartner[] = [
  {
    id: 'partner-greenbean',
    businessName: 'Green Bean Roastery',
    email: 'greenbean@blob.eco',
    passwordHash: '', // No default password allowed
    category: 'cafe',
    city: 'Bucharest',
    status: 'active',
    createdAt: 1789000000000,
  },
  {
    id: 'partner-velora',
    businessName: 'Velora Bike Share',
    email: 'hello@velora.eco',
    passwordHash: '', // No default password allowed
    category: 'mobility',
    city: 'Bucharest',
    status: 'active',
    createdAt: 1789050000000,
  },
  {
    id: 'partner-zeromarket',
    businessName: 'ZeroMarket Refill',
    email: 'team@zeromarket.ro',
    passwordHash: '', // No default password allowed
    category: 'retail',
    city: 'Bucharest',
    status: 'active',
    createdAt: 1789100000000,
  },
];

function createDefaultStore(): AuthStoreData {
  return {
    adminEmail: null,
    adminPasswordHash: null,
    adminClaimedAt: null,
    partners: SEEDED_PUBLIC_PARTNERS.map((p) => ({ ...p })),
    rewards: [],
    usernames: {},
  };
}

function loadStore(): AuthStoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return createDefaultStore();
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
    return {
      adminEmail: typeof parsed.adminEmail === 'string' ? parsed.adminEmail : null,
      adminPasswordHash:
        typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : null,
      adminClaimedAt:
        typeof parsed.adminClaimedAt === 'number' ? parsed.adminClaimedAt : null,
      partners: Array.isArray(parsed.partners)
        ? parsed.partners
        : SEEDED_PUBLIC_PARTNERS.map((p) => ({ ...p })),
      rewards: Array.isArray(parsed.rewards)
        ? (parsed.rewards as StoredReward[])
        : [],
      usernames:
        parsed.usernames && typeof parsed.usernames === 'object' ? parsed.usernames : {},
    };
  } catch {
    return createDefaultStore();
  }
}

function saveStore(data: AuthStoreData): void {
  fs.mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
  const tempPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tempPath, STORE_PATH);
}

const store: AuthStoreData = loadStore();
const sessions = new Map<string, SessionRecord>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function hmacSessionKey(token: string): string {
  return crypto
    .createHmac('sha256', _SESSION_SIGNING_SECRET)
    .update(token, 'utf8')
    .digest('hex');
}

class CloudKitServerError extends Error {
  status: number;
  serverErrorCode?: string;

  constructor(message: string, status = 502, serverErrorCode?: string) {
    super(message);
    this.name = 'CloudKitServerError';
    this.status = status;
    this.serverErrorCode = serverErrorCode;
  }
}

function readCloudKitPrivateKeyPem(): string | null {
  if (CLOUDKIT_PRIVATE_KEY_ENV) {
    const normalized = CLOUDKIT_PRIVATE_KEY_ENV.includes('\\n')
      ? CLOUDKIT_PRIVATE_KEY_ENV.replace(/\\n/g, '\n')
      : CLOUDKIT_PRIVATE_KEY_ENV;
    if (normalized.includes('BEGIN') && normalized.includes('PRIVATE KEY')) {
      return normalized;
    }
  }
  const resolvedRoot = path.resolve(process.cwd());
  const isInsideWorkspace =
    CLOUDKIT_PEM_PATH === path.join(resolvedRoot, 'eckey.pem') ||
    CLOUDKIT_PEM_PATH.startsWith(resolvedRoot + path.sep) ||
    Boolean(process.env.CLOUDKIT_PEM_PATH);
  if (isInsideWorkspace && fs.existsSync(CLOUDKIT_PEM_PATH)) {
    const filePem = fs.readFileSync(CLOUDKIT_PEM_PATH, 'utf8').trim();
    if (filePem.includes('BEGIN') && filePem.includes('PRIVATE KEY')) {
      return filePem;
    }
  }
  return null;
}

function hasCloudKitPrivateKey(): boolean {
  try {
    return Boolean(readCloudKitPrivateKeyPem());
  } catch {
    return false;
  }
}

function signCloudKitServerRequest(
  subpath: string,
  bodyString: string
): { keyId: string; isoDate: string; signatureV1: string } {
  const pem = readCloudKitPrivateKeyPem();
  if (!pem) {
    throw new CloudKitServerError(
      'CloudKit server key PEM is missing. Set CLOUDKIT_PRIVATE_KEY or place eckey.pem on the server.',
      503,
      'KEY_MISSING'
    );
  }
  if (!CLOUDKIT_KEY_ID) {
    throw new CloudKitServerError(
      'CLOUDKIT_KEY_ID is missing on the server.',
      503,
      'KEY_ID_MISSING'
    );
  }
  const isoDate = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const bodyHashBase64 = crypto
    .createHash('sha256')
    .update(bodyString, 'utf8')
    .digest('base64');
  const message = `${isoDate}:${bodyHashBase64}:${subpath}`;
  const signatureV1 = crypto
    .sign('sha256', Buffer.from(message, 'utf8'), pem)
    .toString('base64');
  return {
    keyId: CLOUDKIT_KEY_ID,
    isoDate,
    signatureV1,
  };
}

type CloudKitJsonRecord = {
  recordName?: string;
  recordType?: string;
  recordChangeTag?: string;
  fields?: Record<string, { value: unknown; type?: string }>;
  serverErrorCode?: string;
  reason?: string;
};

type CloudKitJsonResponse = {
  records?: CloudKitJsonRecord[];
  serverErrorCode?: string;
  reason?: string;
  error?: string;
};

async function cloudKitRequest(
  pathname: string,
  body: unknown,
  environment: 'development' | 'production' = CLOUDKIT_ENV
): Promise<CloudKitJsonResponse> {
  const subpath = `/database/1/${encodeURIComponent(CLOUDKIT_CONTAINER)}/${environment}/public/${pathname}`;
  const bodyString = JSON.stringify(body ?? {});
  const { keyId, isoDate, signatureV1 } = signCloudKitServerRequest(subpath, bodyString);
  const url = `https://api.apple-cloudkit.com${subpath}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'X-Apple-CloudKit-Request-KeyID': keyId,
      'X-Apple-CloudKit-Request-ISO8601Date': isoDate,
      'X-Apple-CloudKit-Request-SignatureV1': signatureV1,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: bodyString,
    signal: AbortSignal.timeout(12_000),
  });
  const text = await response.text();
  let data: CloudKitJsonResponse = {};
  try {
    data = text ? (JSON.parse(text) as CloudKitJsonResponse) : {};
  } catch {
    data = { error: text };
  }
  if (!response.ok) {
    throw new CloudKitServerError(
      data.reason || data.serverErrorCode || `CloudKit request failed (${response.status})`,
      response.status === 409 ? 409 : 502,
      data.serverErrorCode
    );
  }
  return data;
}

async function hashPasswordScrypt(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

async function verifyPasswordScrypt(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  try {
    const expected = Buffer.from(hexKey, 'hex');
    const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(sha256Hex(a), 'hex');
  const bufB = Buffer.from(sha256Hex(b), 'hex');
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizePartner(partner: StoredPartner): PublicPartner {
  return {
    id: partner.id,
    businessName: partner.businessName,
    email: partner.email,
    category: partner.category,
    city: partner.city,
    status: partner.status,
    createdAt: partner.createdAt,
  };
}

function issueSession(payload: {
  role: 'admin' | 'partner';
  email: string;
  name: string;
  partnerId?: string;
}): { token: string; session: Omit<SessionRecord, 'tokenHash'> } {
  const now = Date.now();
  const payloadJson = JSON.stringify({
    role: payload.role,
    email: payload.email,
    name: payload.name,
    partnerId: payload.partnerId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  const payloadEncoded = Buffer.from(payloadJson, 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', _SESSION_SIGNING_SECRET)
    .update(payloadEncoded)
    .digest('base64url');
  const token = `${payloadEncoded}.${signature}`;
  const tokenHash = hmacSessionKey(token);
  const record: SessionRecord = {
    tokenHash,
    role: payload.role,
    email: payload.email,
    name: payload.name,
    partnerId: payload.partnerId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(tokenHash, record);
  return {
    token,
    session: {
      role: record.role,
      email: record.email,
      name: record.name,
      partnerId: record.partnerId,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
    },
  };
}

function setPortalSessionCookie(res: Response, token: string): void {
  res.cookie('blob_portal_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader === 'string') {
    const match = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('blob_portal_session='));
    if (match) {
      try {
        return decodeURIComponent(match.slice(match.indexOf('=') + 1)) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function getAuthenticatedSession(req: Request): SessionRecord | null {
  const token = extractBearerToken(req);
  if (!token) return null;

  const separator = token.lastIndexOf('.');
  if (separator > 0) {
    const payloadEncoded = token.slice(0, separator);
    const suppliedSignature = token.slice(separator + 1);
    const expectedSignature = crypto
      .createHmac('sha256', _SESSION_SIGNING_SECRET)
      .update(payloadEncoded)
      .digest('base64url');
    if (
      suppliedSignature.length !== expectedSignature.length ||
      !crypto.timingSafeEqual(
        Buffer.from(suppliedSignature),
        Buffer.from(expectedSignature)
      )
    ) {
      return null;
    }

    try {
      const payload = JSON.parse(
        Buffer.from(payloadEncoded, 'base64url').toString('utf8')
      ) as {
        role: 'admin' | 'partner';
        email: string;
        name: string;
        partnerId?: string;
        createdAt: number;
        expiresAt: number;
      };
      if (
        !payload ||
        (payload.role !== 'admin' && payload.role !== 'partner') ||
        typeof payload.email !== 'string' ||
        typeof payload.name !== 'string' ||
        !Number.isFinite(payload.createdAt) ||
        !Number.isFinite(payload.expiresAt) ||
        Date.now() > payload.expiresAt
      ) {
        return null;
      }
      return {
        tokenHash: hmacSessionKey(token),
        role: payload.role,
        email: payload.email,
        name: payload.name,
        partnerId: payload.partnerId,
        createdAt: payload.createdAt,
        expiresAt: payload.expiresAt,
      };
    } catch {
      return null;
    }
  }

  const tokenHash = hmacSessionKey(token);
  const record = sessions.get(tokenHash);
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    sessions.delete(tokenHash);
    return null;
  }
  return record;
}

function checkRateLimit(key: string, maxAttempts = RATE_LIMIT_MAX_ATTEMPTS): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

function clearRateLimit(key: string): void {
  authAttempts.delete(key);
}

// Strict username validation mirrored identically on Web/Android and iOS
const STRICT_USERNAME_REGEX = /^[a-z0-9_.]{3,20}$/;
const WHITESPACE_OR_ZERO_WIDTH_REGEX = /[\s\u00A0\u200B-\u200D\uFEFF]/;

const RESERVED_USERNAMES = new Set([
  'eu',
  'admin',
  'blob',
  'system',
  'support',
  'official',
  'moderator',
]);

const BANNED_USERNAME_SUBSTRINGS = [
  // Nazi / Fascist / Far-Right leaders & terms
  'hitler',
  'reltih',
  'adolf',
  'adolph',
  'floda',
  'hitlerjugend',
  'meinkampf',
  'mussolini',
  'goebbels',
  'himmler',
  'goering',
  'goring',
  'hermanngoering',
  'hermanngoring',
  'heydrich',
  'eichmann',
  'mengele',
  'rudolfhess',
  'martinbormann',
  'alfredrosenberg',
  'juliusstreicher',
  'oswaldmosley',
  'quisling',
  'petain',
  'franciscofranco',
  'ustase',
  'ustasha',
  'pavelic',
  'waffenss',
  'thirdreich',
  'neonazi',
  'nazi',
  'nazism',
  'fascist',
  'fascism',
  'swastika',
  'swastik',
  'svastica',
  'svastika',
  'svastic',
  'gestapo',
  'fuhrer',
  'fuehrer',
  'siegheil',
  'heilhitler',
  'hitlerwasright',
  'totenkopf',
  'blackshirt',
  'camasinegre',
  'aryan',
  'whitesuprem',
  'whitepower',
  'bloodandhonor',
  'bloodandhonour',
  'combat18',
  'skinhead',
  'altright',
  'kuklux',
  'klansman',
  'rahowa',
  'antisemit',
  'gasjews',
  'killjews',
  'pogrom',
  'holocaust',
  'auschwitz',
  'birkenau',
  'treblinka',
  'dachau',
  'majdanek',
  'sobibor',
  'zyklonb',
  'deathcamp',
  'genocid',
  // Romanian Legionary / Iron Guard ("legionarism") & collaborators
  'legionar',
  'legionari',
  'legionarism',
  'legionarul',
  'legionaru',
  'gardadefier',
  'codreanu',
  'zeleacodreanu',
  'corneliuzelea',
  'horiasima',
  'simahoria',
  'ionmota',
  'motamarin',
  'vasilemarin',
  'nicolaepetrascu',
  'ironguard',
  'cuzist',
  'acuzist',
  'nouadreapta',
  'totulpentrutara',
  'miscarelegionara',
  'cuibullegionar',
  'cuiblegionar',
  'echipamortii',
  'nicadori',
  'decemviri',
  'camasiverzi',
  'camasaverde',
  'salutullegionar',
  'traiascalegiunea',
  'legiuneasicapitanul',
  'legiuneaarhanghelului',
  'arhanghelulmihai',
  'sfantularhanghel',
  'antonescu',
  'ionantonescu',
  'maresalantonescu',
  'pogromiasi',
  // Communist / Totalitarian leaders & terms
  'stalin',
  'lenin',
  'ceausescu',
  'nicolaeceausescu',
  'elenaceausescu',
  'nicuceausescu',
  'maozedong',
  'polpot',
  'cheguevara',
  'karlmarx',
  'kimjong',
  'pinochet',
  'gheorghiudej',
  'anapauker',
  'ilieverdet',
  'valterroman',
  'silviubrucan',
  'teoharigeorgescu',
  'vasileluca',
  'iosifchisinevschi',
  'alexandrudraghici',
  'mironconstantinescu',
  'enverhoxha',
  'lavrentiyberia',
  'dzerzhinsky',
  'yagoda',
  'yezhov',
  'comunist',
  'communist',
  'comunism',
  'communism',
  'bolsevic',
  'bolshevik',
  'bolshevism',
  'gulag',
  'holodomor',
  'katyn',
  'fenomenulpitesti',
  'experimentulpitesti',
  'canalulmortii',
  'komsomol',
  'utecist',
  'marxist',
  'marxism',
  'leninist',
  'leninism',
  'stalinist',
  'stalinism',
  'trotsky',
  'trotki',
  'brezhnev',
  'brejnev',
  'khrushchev',
  'hrusciov',
  'gorbachev',
  'gorbaciov',
  'securist',
  'nkvd',
  'stasi',
  'nomenklatura',
  'proletkult',
  // Extremist codes, terror & violent perpetrators
  '1488',
  '8814',
  'hh88',
  'ss88',
  '88hh',
  'wp88',
  'bh28',
  '28bh',
  'kkk',
  'saddamhussein',
  'osamabinladen',
  'binladen',
  'alqaeda',
  'taliban',
  'daesh',
  'jihadist',
  'terrorist',
  'terorist',
  'breivik',
  'brentontarrant',
  'unabomber',
  'kaczynski',
  'charlesmanson',
  'jeffreydahmer',
  'tedbundy',
  'johnwaynegacy',
  'columbine',
  'schoolshooter',
  'massshooter',
  // Slurs, abuse & Romanian/English troll profanity
  'nigger',
  'nigga',
  'faggot',
  'retardat',
  'retard',
  'pedofil',
  'pedophile',
  'violator',
  'rapist',
  'necrofil',
  'zoofil',
  'killurself',
  'killyourself',
  'pulamea',
  'sugipula',
  'muiepula',
  'muie',
  'muist',
  'muista',
  'pizda',
  'pizdar',
  'curva',
  'futut',
  'futai',
  'coae',
  'laba',
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'cunt',
  'dick',
  'pussy',
];

const BANNED_USERNAME_TOKENS = new Set([
  'mao',
  'marx',
  'engels',
  'kgb',
  'nkvd',
  'stasi',
  'urss',
  'ussr',
  'cccp',
  'pcr',
  'utc',
  'tpt',
  'ss',
  'nsdap',
  'reich',
  'kkk',
  'c18',
  'zog',
  'zelea',
  'sima',
  'mota',
  'garda',
  'legio',
  'beria',
  'tito',
  'franco',
  'mosley',
  'castro',
  'dej',
  'che',
  'heil',
  'sieg',
  'duce',
  'ilduce',
  '1488',
  '8814',
  'hh88',
  'ss88',
  '88hh',
  'isis',
  'isil',
  'hamas',
  'kys',
  'pula',
  'fut',
  'fute',
]);

function isBannedUsernameServer(raw: string): boolean {
  const folded = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase();
  const compact = folded.replace(/[^a-z0-9]/g, '');
  const compactLeet = folded
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/!/g, 'i')
    .replace(/[^a-z0-9]/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b');
  if (!compact && !compactLeet) return false;
  if (
    BANNED_USERNAME_SUBSTRINGS.some(
      (term) => compact.includes(term) || compactLeet.includes(term)
    )
  ) {
    return true;
  }
  const sepTokens = folded.split(/[._\-\s]+/).filter(Boolean);
  const alphaTokens = folded.split(/[._\-\s0-9]+/).filter(Boolean);
  return [...sepTokens, ...alphaTokens].some((tok) => BANNED_USERNAME_TOKENS.has(tok));
}

function validateUsernameStrict(raw: unknown): { ok: true; username: string } | { ok: false; status: 'invalid' | 'reserved'; reason: string } {
  if (typeof raw !== 'string') {
    return { ok: false, status: 'invalid', reason: 'invalid_type' };
  }
  if (raw.length === 0) {
    return { ok: false, status: 'invalid', reason: 'empty' };
  }
  if (isBannedUsernameServer(raw)) {
    return { ok: false, status: 'reserved', reason: 'prohibited' };
  }
  if (WHITESPACE_OR_ZERO_WIDTH_REGEX.test(raw)) {
    return { ok: false, status: 'invalid', reason: 'whitespace' };
  }
  if (raw.length < 3 || raw.length > 20) {
    return { ok: false, status: 'invalid', reason: 'length' };
  }
  if (!STRICT_USERNAME_REGEX.test(raw)) {
    return { ok: false, status: 'invalid', reason: 'characters' };
  }
  if (RESERVED_USERNAMES.has(raw)) {
    return { ok: false, status: 'reserved', reason: 'reserved' };
  }
  return { ok: true, username: raw };
}

function isValidEmail(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) && trimmed.length <= 254;
}

const VALID_PARTNER_CATEGORIES = new Set<PartnerCategory>([
  'cafe',
  'mobility',
  'retail',
  'wellness',
  'services',
]);

const VALID_PARTNER_STATUSES = new Set<PartnerStatus>(['active', 'pending', 'suspended']);

function isAdminSetupRequired(): boolean {
  return !ENV_ADMIN_PASSWORD && !store.adminPasswordHash;
}

function getEffectiveAdminEmail(): string {
  if (ENV_ADMIN_PASSWORD) return ENV_ADMIN_EMAIL;
  return store.adminEmail || ENV_ADMIN_EMAIL;
}

type AuthedRequest = Request & { authSession?: SessionRecord };

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.authSession = session;
  next();
}

function requireRole(role: 'admin' | 'partner') {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (session.role !== role) {
      res.status(403).json({ error: 'Insufficient permissions.' });
      return;
    }
    req.authSession = session;
    next();
  };
}

export async function createBlobApp(): Promise<express.Express> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (no X-Frame-Options so preview iframe continues working)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use('/api', express.json({ limit: '2mb' }));

  // Allow explicit CORS + preflight for same-origin and Capacitor mobile WebViews
  // (`https://localhost`, `capacitor://localhost`, `http://localhost:*`).
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    let originAllowed = !origin;

    if (origin && typeof origin === 'string') {
      try {
        const parsed = new URL(origin);
        const originHost = parsed.host;
        const allowedHost = host ? host.split(',')[0].trim() : '';
        const isCapacitorOrLocal =
          originHost === 'localhost' ||
          originHost.startsWith('localhost:') ||
          originHost === '127.0.0.1' ||
          originHost.startsWith('127.0.0.1:');
        const isSameHost =
          (Boolean(allowedHost) && originHost === allowedHost) ||
          originHost === 'blob-android.vercel.app';
        originAllowed = isCapacitorOrLocal || isSameHost;
      } catch {
        originAllowed = false;
      }
    }

    if (origin && originAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Blob-Owner-Token, X-Blob-Device-UUID'
      );
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    if (req.method === 'OPTIONS') {
      res.status(originAllowed ? 204 : 403).end();
      return;
    }

    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && origin && !originAllowed) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
    next();
  });

  // --- Auth Status & Session ---

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      adminConfigured: !isAdminSetupRequired(),
      adminSetupRequired: isAdminSetupRequired(),
      adminEmailHint: ENV_ADMIN_PASSWORD ? ENV_ADMIN_EMAIL : store.adminEmail || undefined,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const s = req.authSession!;
    res.json({
      session: {
        role: s.role,
        email: s.email,
        name: s.name,
        partnerId: s.partnerId,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      sessions.delete(hmacSessionKey(token));
    }
    res.clearCookie('blob_portal_session', { path: '/' });
    res.json({ ok: true });
  });

  // --- Admin First-Run Claim & Login ---

  let adminSetupLocked = false;

  app.post('/api/auth/admin/setup', async (req, res) => {
    if (adminSetupLocked || !isAdminSetupRequired()) {
      res.status(409).json({ error: 'Admin account is already configured.' });
      return;
    }

    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;

    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please provide a valid admin email.' });
      return;
    }
    if (typeof rawPassword !== 'string' || rawPassword.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }

    adminSetupLocked = true;
    try {
      if (!isAdminSetupRequired()) {
        res.status(409).json({ error: 'Admin account is already configured.' });
        return;
      }
      const cleanEmail = rawEmail.trim().toLowerCase();
      const passwordHash = await hashPasswordScrypt(rawPassword);
      store.adminEmail = cleanEmail;
      store.adminPasswordHash = passwordHash;
      store.adminClaimedAt = Date.now();
      saveStore(store);

      const { token, session } = issueSession({
        role: 'admin',
        email: cleanEmail,
        name: 'Blob Super Admin',
      });
      setPortalSessionCookie(res, token);
      res.status(201).json({ token, session });
    } catch {
      res.status(500).json({ error: 'Failed to configure admin account.' });
    } finally {
      adminSetupLocked = false;
    }
  });

  app.post('/api/auth/admin/login', async (req, res) => {
    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;
    const rateKey = `admin:${req.ip}:${typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : ''}`;

    if (!checkRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait and try again.' });
      return;
    }

    if (isAdminSetupRequired()) {
      res.status(409).json({
        error: 'Admin setup required before signing in.',
        adminSetupRequired: true,
      });
      return;
    }

    if (!isValidEmail(rawEmail) || typeof rawPassword !== 'string' || !rawPassword) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const cleanEmail = rawEmail.trim().toLowerCase();
    const expectedEmail = getEffectiveAdminEmail();
    if (!constantTimeStringEqual(cleanEmail, expectedEmail)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    let ok = false;
    if (ENV_ADMIN_PASSWORD) {
      ok = constantTimeStringEqual(rawPassword, ENV_ADMIN_PASSWORD);
    } else if (store.adminPasswordHash) {
      ok = await verifyPasswordScrypt(rawPassword, store.adminPasswordHash);
    }

    if (!ok) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    clearRateLimit(rateKey);
    const { token, session } = issueSession({
      role: 'admin',
      email: expectedEmail,
      name: 'Blob Super Admin',
    });
    setPortalSessionCookie(res, token);
    res.json({ token, session });
  });

  // --- Partner Self-Registration & Login (least-privilege 'partner' role) ---

  app.post('/api/auth/partner/register', async (req, res) => {
    const rateKey = `partner-reg:${req.ip}`;
    if (!checkRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many requests. Please wait and try again.' });
      return;
    }

    const rawBusinessName = req.body?.businessName;
    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;
    const rawCity = req.body?.city;
    const rawCategory = req.body?.category;

    if (typeof rawBusinessName !== 'string' || rawBusinessName.trim().length < 2) {
      res.status(400).json({ error: 'Business name must be at least 2 characters.' });
      return;
    }
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof rawPassword !== 'string' || rawPassword.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const cleanEmail = rawEmail.trim().toLowerCase();
    const category: PartnerCategory = VALID_PARTNER_CATEGORIES.has(rawCategory)
      ? rawCategory
      : 'cafe';
    const city =
      typeof rawCity === 'string' && rawCity.trim() ? rawCity.trim().slice(0, 32) : 'Bucharest';

    if (store.partners.some((p) => p.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'A partner account with this email already exists.' });
      return;
    }

    const passwordHash = await hashPasswordScrypt(rawPassword);

    // Re-check atomically after async scrypt to prevent duplicate registration races
    if (store.partners.some((p) => p.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'A partner account with this email already exists.' });
      return;
    }

    const partner: StoredPartner = {
      id: `partner-${crypto.randomUUID()}`,
      businessName: rawBusinessName.trim().slice(0, 48),
      email: cleanEmail,
      passwordHash,
      category,
      city,
      status: 'active',
      createdAt: Date.now(),
    };

    store.partners.unshift(partner);
    saveStore(store);

    const { token, session } = issueSession({
      role: 'partner',
      email: partner.email,
      name: partner.businessName,
      partnerId: partner.id,
    });
    setPortalSessionCookie(res, token);

    res.status(201).json({
      token,
      session,
      partner: sanitizePartner(partner),
    });
  });

  app.post('/api/auth/partner/login', async (req, res) => {
    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;
    const rateKey = `partner:${req.ip}:${typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : ''}`;

    if (!checkRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait and try again.' });
      return;
    }

    if (!isValidEmail(rawEmail) || typeof rawPassword !== 'string' || !rawPassword) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const cleanEmail = rawEmail.trim().toLowerCase();
    const match = store.partners.find((p) => p.email.toLowerCase() === cleanEmail);
    if (!match || !match.passwordHash) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const ok = await verifyPasswordScrypt(rawPassword, match.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (match.status === 'suspended') {
      res.status(403).json({ error: 'Partner account is suspended.' });
      return;
    }

    clearRateLimit(rateKey);
    const { token, session } = issueSession({
      role: 'partner',
      email: match.email,
      name: match.businessName,
      partnerId: match.id,
    });
    setPortalSessionCookie(res, token);

    res.json({
      token,
      session,
      partner: sanitizePartner(match),
    });
  });

  // --- Protected Admin Partner Governance Routes ---

  app.get('/api/admin/partners', requireRole('admin'), (_req, res) => {
    res.json({ partners: store.partners.map(sanitizePartner) });
  });

  app.patch('/api/admin/partners/:id/status', requireRole('admin'), (req, res) => {
    const id = req.params.id;
    const nextStatus = req.body?.status;
    if (!VALID_PARTNER_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid partner status.' });
      return;
    }
    const target = store.partners.find((p) => p.id === id);
    if (!target) {
      res.status(404).json({ error: 'Partner not found.' });
      return;
    }
    target.status = nextStatus;
    saveStore(store);
    res.json({ partner: sanitizePartner(target) });
  });

  app.delete('/api/admin/partners/:id', requireRole('admin'), (req, res) => {
    const id = req.params.id;
    const idx = store.partners.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Partner not found.' });
      return;
    }
    store.partners.splice(idx, 1);
    saveStore(store);
    // Invalidate any active sessions belonging to the deleted partner
    for (const [key, session] of sessions.entries()) {
      if (session.partnerId === id) sessions.delete(key);
    }
    res.json({ ok: true });
  });

  // --- Persisted reward offers ---

  app.get('/api/rewards', (_req, res) => {
    res.json({
      rewards: store.rewards
        .slice()
        .sort((a, b) => b.createdAt - a.createdAt),
    });
  });

  app.get('/api/cloudkit/status', async (_req, res) => {
    if (!hasCloudKitPrivateKey()) {
      res.status(503).json({
        ok: false,
        error: 'CloudKit server key PEM is missing. Set CLOUDKIT_PRIVATE_KEY or place eckey.pem on the server.',
      });
      return;
    }
    const environments: Array<'production' | 'development'> =
      CLOUDKIT_ENV === 'production'
        ? ['production', 'development']
        : ['development', 'production'];
    const errors: string[] = [];
    for (const environment of environments) {
      try {
        await cloudKitRequest('records/query', {
          zoneID: { zoneName: '_defaultZone' },
          query: { recordType: 'EnvReport' },
          resultsLimit: 1,
        }, environment);
        res.json({ ok: true, container: CLOUDKIT_CONTAINER, environment });
        return;
      } catch (error) {
        errors.push(`${environment}: ${error instanceof Error ? error.message : 'Unknown CloudKit error'}`);
      }
    }
    res.status(502).json({
      ok: false,
      error: errors.join(' | ') || 'CloudKit server connection failed.',
    });
  });

  app.post('/api/cloudkit/reports', async (req, res) => {
    const rateKey = `ck-report:${req.ip}`;
    if (!checkRateLimit(rateKey, 60)) {
      res.status(429).json({ ok: false, error: 'Too many report submissions. Please wait and try again.' });
      return;
    }

    if (!hasCloudKitPrivateKey()) {
      res.status(503).json({
        ok: false,
        error: 'CloudKit server key PEM is missing. Set CLOUDKIT_PRIVATE_KEY or place eckey.pem on the server.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const rawScore = Number(body.score);
    const rawPoints = Number(body.pointsEarned ?? 0);
    const rawTs = Number(body.timestamp ?? Date.now());
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const place = typeof body.place === 'string' ? body.place.trim().slice(0, 160) : '';
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 60) : 'clean';

    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      res.status(400).json({ ok: false, error: 'Invalid coordinates.' });
      return;
    }
    if (!Number.isFinite(rawScore) || !title) {
      res.status(400).json({ ok: false, error: 'Invalid report payload.' });
      return;
    }

    const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
    let username = 'blob';
    if (rawUsername) {
      const lower = rawUsername.toLowerCase();
      if (lower === 'blob') {
        username = 'blob';
      } else {
        const validation = validateUsernameStrict(lower);
        if (!validation.ok && validation.reason === 'prohibited') {
          res.status(400).json({ ok: false, error: 'Username is not allowed.' });
          return;
        }
        username = validation.ok ? validation.username : lower.replace(/[^a-z0-9_.]/g, '').slice(0, 20) || 'blob';
      }
    }

    const safeRecordIdRaw =
      typeof body.recordName === 'string' && body.recordName.trim()
        ? body.recordName.trim()
        : typeof body.id === 'string' && body.id.trim()
          ? `report_${body.id.trim()}`
          : `report_${crypto.randomUUID()}`;
    const recordName = /^[A-Za-z0-9_.-]{3,128}$/.test(safeRecordIdRaw)
      ? safeRecordIdRaw
      : `report_${crypto.randomUUID()}`;

    const score = Math.max(0, Math.min(10, Math.round(rawScore)));
    const pointsEarned = Number.isFinite(rawPoints) ? Math.max(0, Math.min(26, Math.round(rawPoints))) : 0;
    const timestamp = Number.isFinite(rawTs) && rawTs > 1_500_000_000_000 && rawTs < Date.now() + 86_400_000
      ? Math.round(rawTs)
      : Date.now();

    // Exact 9 fields verified in CloudKit production `EnvReport` schema.
    const fields: Record<string, { value: string | number }> = {
      latitude: { value: lat },
      longitude: { value: lng },
      pollutionScore: { value: score },
      detectionResult: { value: title },
      timestamp: { value: timestamp },
      username: { value: username },
      pointsEarned: { value: pointsEarned },
      frequencyTitle: { value: category || 'clean' },
      frequencyDescription: { value: place || title },
    };

    try {
      const result = await cloudKitRequest('records/modify', {
        zoneID: { zoneName: '_defaultZone' },
        operations: [
          {
            operationType: 'forceUpdate',
            record: {
              recordName,
              recordType: 'EnvReport',
              fields,
            },
          },
        ],
      });
      const saved = result.records?.[0];
      if (!saved || saved.serverErrorCode) {
        res.status(502).json({
          ok: false,
          error: saved?.reason || saved?.serverErrorCode || 'CloudKit rejected the report.',
        });
        return;
      }
      res.status(201).json({
        ok: true,
        recordName: saved.recordName || recordName,
        environment: CLOUDKIT_ENV,
      });
    } catch (error) {
      const status = error instanceof CloudKitServerError ? error.status : 502;
      res.status(status).json({
        ok: false,
        error: error instanceof Error ? error.message : 'CloudKit report save failed.',
      });
    }
  });

  app.post('/api/cloudkit/identities', async (req, res) => {
    const rateKey = `ck-identity:${req.ip}`;
    if (!checkRateLimit(rateKey, 20)) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please wait and try again.' });
      return;
    }

    if (!hasCloudKitPrivateKey()) {
      res.status(503).json({
        ok: false,
        error: 'CloudKit server key PEM is missing. Set CLOUDKIT_PRIVATE_KEY or place eckey.pem on the server.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const validation = validateUsernameStrict(body.username);
    if (!validation.ok) {
      res.status(400).json({
        ok: false,
        status: validation.status,
        error: 'Username does not meet format requirements.',
      });
      return;
    }

    const clean = validation.username;
    const displayName =
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 48)
        : clean;
    const deviceUUID =
      typeof body.deviceUUID === 'string' && body.deviceUUID.trim().length >= 8 && body.deviceUUID.trim().length <= 128
        ? body.deviceUUID.trim()
        : '';
    if (!deviceUUID) {
      res.status(400).json({ ok: false, error: 'Missing valid device identifier.' });
      return;
    }
    const deviceSignature =
      typeof body.deviceSignature === 'string'
        ? body.deviceSignature.trim().slice(0, 128)
        : sha256Hex(`${clean}:${deviceUUID}`);
    const recordName = `user_${clean}`;
    const now = Date.now();

    try {
      const lookupRes = await cloudKitRequest('records/lookup', {
        zoneID: { zoneName: '_defaultZone' },
        records: [{ recordName }],
      });
      let existing = lookupRes.records?.[0];
      if (existing?.serverErrorCode === 'NOT_FOUND') {
        existing = undefined;
      } else if (existing?.serverErrorCode) {
        res.status(502).json({ ok: false, error: existing.reason || existing.serverErrorCode });
        return;
      }

      if (!existing) {
        const queryRes = await cloudKitRequest('records/query', {
          zoneID: { zoneName: '_defaultZone' },
          query: {
            recordType: 'UserIdentity',
            filterBy: [
              {
                fieldName: 'username',
                comparator: 'EQUALS',
                fieldValue: { value: clean },
              },
            ],
          },
          resultsLimit: 1,
        });
        const matched = queryRes.records?.[0];
        if (matched && !matched.serverErrorCode) {
          existing = matched;
        }
      }

      if (existing) {
        const existingOwner = String(existing.fields?.deviceUUID?.value || '');
        if (existingOwner !== deviceUUID) {
          res.status(409).json({
            ok: false,
            status: 'takenByOther',
            error: 'Acest nume de utilizator este deja folosit.',
          });
          return;
        }
      }

      const rawCreatedAt = Number(body.createdAt ?? now);
      const createdAt = Number.isFinite(rawCreatedAt) && rawCreatedAt > 1_500_000_000_000
        ? Math.round(rawCreatedAt)
        : now;

      const fields: Record<string, { value: string | number }> = {
        username: { value: clean },
        displayName: { value: displayName },
        deviceUUID: { value: deviceUUID },
        devicePublicKey: { value: deviceUUID },
        deviceSignature: { value: deviceSignature },
        score: { value: Number(existing?.fields?.score?.value ?? 0) },
        createdAt: { value: Number(existing?.fields?.createdAt?.value ?? createdAt) },
        updatedAt: { value: now },
      };

      const modifyRes = await cloudKitRequest('records/modify', {
        zoneID: { zoneName: '_defaultZone' },
        operations: [
          {
            operationType: existing ? 'update' : 'create',
            record: {
              recordName: existing?.recordName || recordName,
              recordType: 'UserIdentity',
              ...(existing?.recordChangeTag ? { recordChangeTag: existing.recordChangeTag } : {}),
              fields,
            },
          },
        ],
      });

      const saved = modifyRes.records?.[0];
      if (!saved || saved.serverErrorCode) {
        if (
          saved?.serverErrorCode === 'CONFLICT' ||
          saved?.serverErrorCode === 'SERVER_RECORD_CHANGED' ||
          saved?.serverErrorCode === 'RECORD_ALREADY_EXISTS'
        ) {
          res.status(409).json({
            ok: false,
            status: 'takenByOther',
            error: 'Acest nume de utilizator este deja folosit.',
          });
          return;
        }
        res.status(502).json({
          ok: false,
          error: saved?.reason || saved?.serverErrorCode || 'CloudKit rejected the user identity.',
        });
        return;
      }

      res.status(existing ? 200 : 201).json({
        ok: true,
        recordName: saved.recordName || recordName,
        environment: CLOUDKIT_ENV,
      });
    } catch (error) {
      const status = error instanceof CloudKitServerError ? error.status : 502;
      res.status(status).json({
        ok: false,
        error: error instanceof Error ? error.message : 'CloudKit identity save failed.',
      });
    }
  });

  app.post('/api/cloudkit/rewards/:id', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.authSession!;
    const reward = store.rewards.find((item) => {
      if (item.id !== req.params.id) return false;
      return session.role === 'admin' || item.partnerId === session.partnerId;
    });
    if (!reward) {
      res.status(404).json({ error: 'Reward not found.' });
      return;
    }
    try {
      const result = await cloudKitRequest('records/modify', {
        zoneID: { zoneName: '_defaultZone' },
        operations: [
          {
            operationType: 'forceUpdate',
            record: {
              recordName: `reward_${reward.id}`,
              recordType: 'BlobReward',
              fields: {
                rewardId: { value: reward.id },
                partnerId: { value: reward.partnerId },
                partnerName: { value: reward.partnerName },
                title: { value: reward.title },
                description: { value: reward.description },
                pointsCost: { value: reward.pointsCost },
                category: { value: reward.category },
                active: { value: reward.active ? 1 : 0 },
                redemptionCount: { value: reward.redemptionCount },
                createdAtMs: { value: reward.createdAt },
              },
            },
          },
        ],
      });
      res.json({ ok: true, result });
    } catch (error) {
      const status = error instanceof CloudKitServerError ? error.status : 502;
      res.status(status).json({
        ok: false,
        error: error instanceof Error ? error.message : 'CloudKit save failed.',
      });
    }
  });

  app.post('/api/rewards', requireRole('partner'), (req: AuthedRequest, res) => {
    const session = req.authSession!;
    const partner = store.partners.find((item) => item.id === session.partnerId);
    if (!partner) {
      res.status(404).json({ error: 'Partner account not found.' });
      return;
    }

    const body = req.body || {};
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 120) : '';
    const pointsCost = Number(body.pointsCost);
    const category = ['food', 'mobility', 'shopping', 'eco'].includes(body.category)
      ? body.category
      : 'eco';
    const photoDataUrl =
      typeof body.photoDataUrl === 'string' && body.photoDataUrl.startsWith('data:image/')
        ? body.photoDataUrl.slice(0, 1_500_000)
        : undefined;

    if (!title || !Number.isFinite(pointsCost) || pointsCost < 5) {
      res.status(400).json({ error: 'Invalid reward data.' });
      return;
    }

    const reward: StoredReward = {
      id: typeof body.id === 'string' && body.id ? body.id : `rew-${crypto.randomUUID()}`,
      partnerId: partner.id,
      partnerName: partner.businessName,
      title,
      description,
      pointsCost: Math.min(10000, Math.round(pointsCost)),
      category,
      active: body.active !== false,
      stockLimit: body.stockLimit ? Math.max(1, Math.round(Number(body.stockLimit))) : undefined,
      photoDataUrl,
      redemptionCount: 0,
      createdAt: Number(body.createdAt) || Date.now(),
    };
    store.rewards.unshift(reward);
    saveStore(store);
    res.status(201).json({ reward });
  });

  app.patch('/api/rewards/:id', requireAuth, (req: AuthedRequest, res) => {
    const session = req.authSession!;
    const index = store.rewards.findIndex((reward) => {
      if (reward.id !== req.params.id) return false;
      return session.role === 'admin' || reward.partnerId === session.partnerId;
    });
    if (index < 0) {
      res.status(404).json({ error: 'Reward not found.' });
      return;
    }

    const current = store.rewards[index];
    const body = req.body || {};
    store.rewards[index] = {
      ...current,
      title: typeof body.title === 'string' ? body.title.trim().slice(0, 60) : current.title,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 120) : current.description,
      pointsCost: Number.isFinite(Number(body.pointsCost)) ? Math.min(10000, Math.max(5, Math.round(Number(body.pointsCost)))) : current.pointsCost,
      category: ['food', 'mobility', 'shopping', 'eco'].includes(body.category) ? body.category : current.category,
      active: typeof body.active === 'boolean' ? body.active : current.active,
      stockLimit: body.stockLimit === undefined ? current.stockLimit : (body.stockLimit ? Math.max(1, Math.round(Number(body.stockLimit))) : undefined),
      photoDataUrl:
        typeof body.photoDataUrl === 'string' && body.photoDataUrl.startsWith('data:image/')
          ? body.photoDataUrl.slice(0, 1_500_000)
          : current.photoDataUrl,
      redemptionCount: Number.isFinite(Number(body.redemptionCount)) ? Math.max(0, Math.round(Number(body.redemptionCount))) : current.redemptionCount,
    };
    saveStore(store);
    res.json({ reward: store.rewards[index] });
  });

  app.delete('/api/rewards/:id', requireAuth, (req: AuthedRequest, res) => {
    const session = req.authSession!;
    const index = store.rewards.findIndex((reward) => {
      if (reward.id !== req.params.id) return false;
      return session.role === 'admin' || reward.partnerId === session.partnerId;
    });
    if (index < 0) {
      res.status(404).json({ error: 'Reward not found.' });
      return;
    }
    store.rewards.splice(index, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Atomic Server-Side Username Check & Claim Registry ---

  app.get('/api/usernames/check', (req, res) => {
    const raw = req.query.username;
    const validation = validateUsernameStrict(raw);
    if (!validation.ok) {
      res.json({ status: validation.status, reason: validation.reason });
      return;
    }

    const existing = store.usernames[validation.username];
    if (!existing) {
      res.json({ status: 'available' });
      return;
    }

    const ownerToken = req.headers['x-blob-owner-token'];
    if (
      typeof ownerToken === 'string' &&
      ownerToken.trim().length >= 16 &&
      (
        constantTimeStringEqual(sha256Hex(ownerToken.trim()), existing.ownerTokenHash) ||
        (existing.ownerTokenHashes || []).some((hash) =>
          constantTimeStringEqual(sha256Hex(ownerToken.trim()), hash)
        )
      )
    ) {
      res.json({ status: 'ownedByCurrent', displayName: existing.displayName });
      return;
    }

    res.json({ status: 'takenByOther' });
  });

  app.post('/api/usernames/claim', (req, res) => {
    const validation = validateUsernameStrict(req.body?.username);
    if (!validation.ok) {
      res.status(400).json({ status: validation.status, reason: validation.reason });
      return;
    }

    const displayNameRaw =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const displayName = displayNameRaw.slice(0, 48) || validation.username;
    const passwordHash =
      typeof req.body?.passwordHash === 'string' &&
      req.body.passwordHash.startsWith('pbkdf2-sha256$210000$')
        ? req.body.passwordHash.slice(0, 256)
        : '';

    const ownerTokenHeader =
      typeof req.headers['x-blob-owner-token'] === 'string'
        ? req.headers['x-blob-owner-token'].trim()
        : '';

    const referredByValidation =
      typeof req.body?.referredBy === 'string' && req.body.referredBy.length > 0
        ? validateUsernameStrict(req.body.referredBy)
        : null;

    // Synchronous atomic check-and-set eliminates TOCTOU races
    const existing = store.usernames[validation.username];
    const now = Date.now();

    if (existing) {
      if (
        ownerTokenHeader.length >= 16 &&
        (
          constantTimeStringEqual(sha256Hex(ownerTokenHeader), existing.ownerTokenHash) ||
          (existing.ownerTokenHashes || []).some((hash) =>
            constantTimeStringEqual(sha256Hex(ownerTokenHeader), hash)
          )
        )
      ) {
        existing.displayName = displayName;
        if (passwordHash) existing.passwordHash = passwordHash;
        existing.updatedAt = now;
        saveStore(store);
        res.json({
          status: 'ownedByCurrent',
          username: existing.username,
          displayName: existing.displayName,
        });
        return;
      }
      res.status(409).json({
        status: 'takenByOther',
        error: 'Username is already claimed.',
      });
      return;
    }

    const issuedOwnerToken =
      ownerTokenHeader.length >= 32
        ? ownerTokenHeader
        : crypto.randomBytes(32).toString('base64url');
    const ownerTokenHash = sha256Hex(issuedOwnerToken);

    store.usernames[validation.username] = {
      username: validation.username,
      displayName,
      ownerTokenHash,
      ...(passwordHash ? { passwordHash } : {}),
      createdAt: now,
      updatedAt: now,
      ...(referredByValidation && referredByValidation.ok
        ? { referredBy: referredByValidation.username }
        : {}),
    };
    saveStore(store);

    res.status(201).json({
      status: 'claimed',
      username: validation.username,
      displayName,
      ownerToken: issuedOwnerToken,
    });
  });

  app.post('/api/usernames/login', (req, res) => {
    const validation = validateUsernameStrict(req.body?.username);
    if (!validation.ok) {
      res.status(400).json({ status: validation.status, reason: validation.reason });
      return;
    }

    const passwordHash =
      typeof req.body?.passwordHash === 'string'
        ? req.body.passwordHash.slice(0, 256)
        : '';
    const existing = store.usernames[validation.username];
    if (
      !existing ||
      !existing.passwordHash ||
      !passwordHash ||
      !constantTimeStringEqual(passwordHash, existing.passwordHash)
    ) {
      res.status(401).json({ status: 'invalidCredentials', error: 'Invalid username or password.' });
      return;
    }

    const ownerToken = crypto.randomBytes(32).toString('base64url');
    const ownerTokenHash = sha256Hex(ownerToken);
    existing.ownerTokenHashes = Array.from(
      new Set([...(existing.ownerTokenHashes || []), ownerTokenHash])
    ).slice(-20);
    existing.updatedAt = Date.now();
    saveStore(store);

    res.json({
      status: 'loggedIn',
      username: existing.username,
      displayName: existing.displayName,
      ownerToken,
    });
  });

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Vite dev middleware or production static build
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

async function startServer(): Promise<void> {
  const app = await createBlobApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Blob server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VERCEL !== '1') {
  void startServer();
}
