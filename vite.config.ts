import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolvePublicClientConfig } from './scripts/mobile-env.mjs';

export default defineConfig(({ mode }) => {
  const publicBuildConfig = resolvePublicClientConfig({
    rootDir: process.cwd(),
    mode,
  });

  const basePath = process.env.VITE_BASE_PATH?.trim() || '/';

  return {
    base: basePath,
    plugins: [react(), tailwindcss()],
    define: {
      __BLOB_BUILD_CONFIG__: JSON.stringify(publicBuildConfig),
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/maplibre-gl')) return 'maplibre';
            if (id.includes('node_modules/lucide-react')) return 'icons';
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
    },
  };
});
