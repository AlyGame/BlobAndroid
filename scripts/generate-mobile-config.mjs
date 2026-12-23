import fs from 'node:fs';
import path from 'node:path';
import { resolvePublicClientConfig } from './mobile-env.mjs';

const modeArgIndex = process.argv.indexOf('--mode');
const mode =
  modeArgIndex !== -1 && process.argv[modeArgIndex + 1]
    ? process.argv[modeArgIndex + 1]
    : process.env.MODE || 'production';

const resetOnly = process.argv.includes('--reset');

const outPath = path.join(process.cwd(), 'src', 'config', 'generatedMobileConfig.ts');
fs.mkdirSync(path.dirname(outPath), { recursive: true });

function readExistingGeneratedConfig() {
  if (!fs.existsSync(outPath)) return null;
  try {
    const raw = fs.readFileSync(outPath, 'utf8');
    const match = raw.match(/export const GENERATED_MOBILE_CONFIG: GeneratedMobileConfig = (\{[\s\S]*?\}) as const;/);
    if (!match) return null;
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

const existingConfig = resetOnly ? null : readExistingGeneratedConfig();
const resolvedConfig = resetOnly
  ? {
      mapKitToken: '',
      cloudKitContainerId: '',
      cloudKitApiToken: '',
      cloudKitEnv: 'development',
      apiBaseUrl: '',
    }
  : resolvePublicClientConfig({ rootDir: process.cwd(), mode });

const config = existingConfig
  ? {
      mapKitToken: resolvedConfig.mapKitToken || existingConfig.mapKitToken || '',
      cloudKitContainerId: resolvedConfig.cloudKitContainerId || existingConfig.cloudKitContainerId || '',
      cloudKitApiToken: resolvedConfig.cloudKitApiToken || existingConfig.cloudKitApiToken || '',
      cloudKitEnv: resolvedConfig.cloudKitApiToken
        ? resolvedConfig.cloudKitEnv
        : existingConfig.cloudKitEnv || resolvedConfig.cloudKitEnv,
      apiBaseUrl: resolvedConfig.apiBaseUrl || existingConfig.apiBaseUrl || '',
    }
  : resolvedConfig;

const content = `// Auto-generated at compile time by scripts/generate-mobile-config.mjs.
// Contains ONLY public client-safe configuration (never private keys or server secrets).
// Safe empty defaults are used when compiling without a .env file.

export interface GeneratedMobileConfig {
  mapKitToken: string;
  cloudKitContainerId: string;
  cloudKitApiToken: string;
  cloudKitEnv: 'development' | 'production';
  apiBaseUrl: string;
}

export const GENERATED_MOBILE_CONFIG: GeneratedMobileConfig = ${JSON.stringify(config, null, 2)} as const;
`;

fs.writeFileSync(outPath, content, 'utf8');

const summary = [
  `mapKitToken=${config.mapKitToken ? 'configured' : 'absent (using MapLibre vector fallback)'}`,
  `cloudKit=${config.cloudKitContainerId && config.cloudKitApiToken ? `configured (${config.cloudKitEnv})` : `local-only (${config.cloudKitEnv})`}`,
  `apiBaseUrl=${config.apiBaseUrl ? config.apiBaseUrl : 'none (offline-first)'}`,
].join(' | ');

console.log(`[blob-config] Generated mobile config (${mode}): ${summary}`);
