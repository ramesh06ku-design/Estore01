import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));
const devConfig = JSON.parse(fs.readFileSync(path.resolve(root, '../scripts/dev-config.json'), 'utf8')) as { backendPort:number;frontendPort:number };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(root, 'src') } },
  server: {
    host: '0.0.0.0',
    port: devConfig.frontendPort,
    strictPort: true,
    allowedHosts: ['localhost', '.localhost'],
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${devConfig.backendPort}`,
        changeOrigin: false,
      },
    },
  },
  build: { sourcemap: false, target: 'es2022' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: true,
    clearMocks: true,
  },
});
