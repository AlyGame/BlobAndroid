import fs from 'node:fs';
import path from 'node:path';

export const PUBLIC_ENV_KEYS = [
  'VITE_MAPKIT_TOKEN',
  'VITE_CLOUDKIT_CONTAINER_ID',
  'VITE_CLOUDKIT_API_TOKEN',
  'VITE_CLOUDKIT_ENV',
  'VITE_API_BASE_URL',
];

const PRIVATE_KEY_MARKERS = [
  'BEGIN PRIVATE KEY',
  'BEGIN EC PRIVATE KEY',
  'BEGIN RSA PRIVATE KEY',
  '-----BEGIN',
];

function stripQuotes(val) {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseDotEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const rawValue = trimmed.slice(eqIndex + 1);
    result[key] = stripQuotes(rawValue);
  }
  return result;
}

function looksLikePrivateSecret(value) {
  if (!value) return false;
  const upper = value.toUpperCase();
  return PRIVATE_KEY_MARKERS.some((marker) => upper.includes(marker));
}

function sanitizePublicUrl(value) {
  const clean = (value || '').trim();
  if (!clean) return '';
  if (
    clean.startsWith('https://') ||
    clean.startsWith('http://localhost') ||
    clean.startsWith('http://127.0.0.1') ||
    clean.startsWith('/')
  ) {
    return clean.replace(/\/+$/, '');
  }
  return '';
}

export function resolvePublicClientConfig({
  rootDir = process.cwd(),
  mode = process.env.NODE_ENV || 'production',
  env = process.env,
} = {}) {
  // Match Vite precedence on build host: process.env > .env.<mode>.local > .env.local > .env.<mode> > .env
  const envFiles = [
    '.env',
    `.env.${mode}`,
    '.env.local',
    `.env.${mode}.local`,
  ];

  const fileValues = {};
  for (const rel of envFiles) {
    Object.assign(fileValues, parseDotEnvFile(path.join(rootDir, rel)));
  }

  const readPublicVar = (key) => {
    const raw = (env[key] ?? fileValues[key] ?? '').trim();
    if (looksLikePrivateSecret(raw)) {
      console.warn(
        `[blob-config] Refusing to bundle private key material detected in ${key}. Keep .p8/private keys server-side or CI-only.`
      );
      return '';
    }
    return raw;
  };

  const rawCkEnv = readPublicVar('VITE_CLOUDKIT_ENV').toLowerCase();
  const cloudKitEnv =
    rawCkEnv === 'production' || rawCkEnv === 'development'
      ? rawCkEnv
      : mode === 'production'
        ? 'production'
        : 'development';

  return {
    mapKitToken: readPublicVar('VITE_MAPKIT_TOKEN'),
    cloudKitContainerId: readPublicVar('VITE_CLOUDKIT_CONTAINER_ID'),
    cloudKitApiToken: readPublicVar('VITE_CLOUDKIT_API_TOKEN'),
    cloudKitEnv,
    apiBaseUrl: sanitizePublicUrl(readPublicVar('VITE_API_BASE_URL')),
  };
}
