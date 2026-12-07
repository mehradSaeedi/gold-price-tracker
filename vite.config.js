import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('.', import.meta.url)));

export default defineConfig({
  root: resolve(projectRoot, 'web'),
  plugins: [react()],
  base: '/',
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/charting_library': 'http://localhost:8080',
      '/fonts': 'http://localhost:8080',
    },
  },
  build: {
    outDir: resolve(projectRoot, 'cmd/scraper/frontend/dist'),
    emptyOutDir: true,
    sourcemap: false,
  },
});
