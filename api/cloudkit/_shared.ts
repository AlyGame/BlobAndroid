import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

export const CLOUDKIT_CONTAINER = (
  process.env.CLOUDKIT_CONTAINER || 'iCloud.com.sebastian.blob'
).trim();

export const CLOUDKIT_ENV: 'development' | 'production' =
  (process.env.CLOUDKIT_ENV || 'production').trim() === 'development'
    ? 'development'
    : 'production';

export const CLOUDKIT_KEY_ID = (
  process.env.CLOUDKIT_KEY_ID ||
  'c251eaf84e0247efbb396ab0dadeac8b6570eede05cd9a539aeb8b104448e33e'
).trim();

const CLOUDKIT_PEM_PATH = path.resolve(
  (process.env.CLOUDKIT_PEM_PATH || path.join(process.cwd(), 'eckey.pem')).trim()
);

const ALLOWED_EXTRA_HOSTS = new Set([
  'blob-android.vercel.app',
]);

export class CloudKitServerError extends Error {
  status: number;
  serverErrorCode?: string;

  constructor(message: string, status = 502, serverErrorCode?: string) {
    super(message);
    this.name = 'CloudKitServerError';
    this.status = status;
    this.serverErrorCode = serverErrorCode;
  }
}

export type CloudKitJsonRecord = {
  recordName?: string;
  recordType?: string;
  recordChangeTag?: string;
  fields?: Record<string, { value: unknown; type?: string }>;
  serverErrorCode?: string;
  reason?: string;
};

export type CloudKitJsonResponse = {
  records?: CloudKitJsonRecord[];
  serverErrorCode?: string;
  reason?: string;
  error?: string;
};

function getHeader(req: VercelLikeRequest, name: string): string {
  const raw = req.headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] || '';
  return typeof raw === 'string' ? raw : '';
}

export function applyCloudKitCors(
  req: VercelLikeRequest,
  res: VercelLikeResponse,
  methods = 'GET, POST, OPTIONS'
): boolean {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');

  const origin = getHeader(req, 'origin');
  const host = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
  let originAllowed = !origin;

  if (origin) {
    try {
      const originHost = new URL(origin).host;
      const allowedHost = host ? host.split(',')[0].trim() : '';
      const isCapacitorOrLocal =
        originHost === 'localhost' ||
        originHost.startsWith('localhost:') ||
        originHost === '127.0.0.1' ||
        originHost.startsWith('127.0.0.1:');
      const isSameOrAllowlisted =
        (Boolean(allowedHost) && originHost === allowedHost) ||
        ALLOWED_EXTRA_HOSTS.has(originHost);
      originAllowed = isCapacitorOrLocal || isSameOrAllowlisted;
    } catch {
      originAllowed = false;
    }
  }

  if (origin && originAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', methods);
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Blob-Owner-Token, X-Blob-Device-UUID'
    );
  }

  if (req.method === 'OPTIONS') {
    res.status(originAllowed ? 204 : 403).end();
    return false;
  }

  if (req.method && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && origin && !originAllowed) {
    res.status(403).json({ ok: false, error: 'Cross-origin request blocked.' });
    return false;
  }

  return true;
}

export function readCloudKitPrivateKeyPem(): string | null {
  const envKey = (process.env.CLOUDKIT_PRIVATE_KEY || '').trim();
  if (envKey) {
    const normalized = envKey.includes('\\n') ? envKey.replace(/\\n/g, '\n') : envKey;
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

export function hasCloudKitPrivateKey(): boolean {
  try {
    return Boolean(readCloudKitPrivateKeyPem());
  } catch {
    return false;
  }
}

export function signCloudKitServerRequest(
  subpath: string,
  bodyString: string
): { keyId: string; isoDate: string; signatureV1: string } {
  const pem = readCloudKitPrivateKeyPem();
  if (!pem) {
    throw new CloudKitServerError(
      'CloudKit server key PEM is missing. Set CLOUDKIT_PRIVATE_KEY in Vercel Environment Variables.',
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

export async function cloudKitRequest(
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

export function parseJsonBody(req: VercelLikeRequest): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
    try {
      const parsed = JSON.parse(req.body.toString('utf8'));
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}
