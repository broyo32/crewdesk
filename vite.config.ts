/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  resolve:
    mode === 'demo'
      ? {
          alias: {
            'firebase/firestore': '/src/demo/firestore.ts',
            'firebase/auth': '/src/demo/auth.ts',
            'firebase/messaging': '/src/demo/messaging.ts',
          },
        }
      : {},
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'CrewDesk',
        short_name: 'CrewDesk',
        description: 'Calendario, compra e hijos, compartidos.',
        lang: 'es',
        start_url: '/',
        display: 'standalone',
        background_color: '#FBF7F1',
        theme_color: '#FBF7F1',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
}));
