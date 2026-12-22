import fs from 'node:fs';
import path from 'node:path';
import { resolvePublicClientConfig } from './mobile-env.mjs';

const modeArgIndex = process.argv.indexOf('--mode');
const mode =
  modeArgIndex !== -1 && process.argv[modeArgIndex + 1]
    ? process.argv[modeArgIndex + 1]
    : process.env.MODE || 'production';

const resetOnly = process.argv.includes('--reset');

const config = resetOnly
  ? {
      mapKitToken: '',
      cloudKitContainerId: '',
      cloudKitApiToken: '',
      cloudKitEnv: 'development',
      apiBaseUrl: '',
    }
  : resolvePublicClientConfig({ rootDir: process.cwd(), mode });

const outPath = path.join(process.cwd(), 'src', 'config', 'generatedMobileConfig.ts');
fs.mkdirSync(path.dirname(outPath), { recursive: true });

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
