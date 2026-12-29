import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  base: process.env.PAGES_BASE || '/',
  plugins: [react()],
  server: { host: '0.0.0.0', allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      // Multi-page: nämna alla HTML-entrypunkter så bägge byggs till dist/
      input: {
        main: resolve(__dirname, 'index.html'),
        game: resolve(__dirname, 'game.html'),
      },
      output: { manualChunks: { 'vendor-three': ['three'], 'vendor-react': ['react', 'react-dom/client', 'react/jsx-runtime'] } },
    },
  },
});
