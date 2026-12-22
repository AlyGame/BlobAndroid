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

// Ephemeral fallback signing secret if unset (not persisted or placed in .env.example).
const _SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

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

type StoredUsername = {
  username: string;
  displayName: string;
  ownerTokenHash: string;
  createdAt: number;
  updatedAt: number;
  referredBy?: string;
};

type AuthStoreData = {
  adminEmail: string | null;
  adminPasswordHash: string | null;
  adminClaimedAt: number | null;
  partners: StoredPartner[];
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
  const token = crypto.randomBytes(32).toString('base64url');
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

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return null;
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length > 0 ? token : null;
}

function getAuthenticatedSession(req: Request): SessionRecord | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const tokenHash = hmacSessionKey(token);
  const record = sessions.get(tokenHash);
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    sessions.delete(tokenHash);
    return null;
  }
  return record;
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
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

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (no X-Frame-Options so preview iframe continues working)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use('/api', express.json({ limit: '100kb' }));

  // Reject cross-origin state-changing API calls when Origin header is present and mismatched
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          const allowedHost = host.split(',')[0].trim();
          const isLocalDev =
            originHost.startsWith('localhost') ||
            originHost.startsWith('127.0.0.1') ||
            originHost === allowedHost;
          if (!isLocalDev) {
            res.status(403).json({ error: 'Cross-origin request blocked.' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Invalid origin header.' });
          return;
        }
      }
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
      constantTimeStringEqual(sha256Hex(ownerToken.trim()), existing.ownerTokenHash)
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
        constantTimeStringEqual(sha256Hex(ownerTokenHeader), existing.ownerTokenHash)
      ) {
        existing.displayName = displayName;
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Blob server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
