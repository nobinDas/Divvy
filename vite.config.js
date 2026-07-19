import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Divvy',
        short_name: 'Divvy',
        description:
          'Split trip expenses with friends — no account, everything stays on your device.',
        id: '/',
        start_url: '/',
        display: 'standalone',
        theme_color: '#ec3013',
        background_color: '#ec3013', // matches the splash for a seamless launch
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache the whole app shell (incl. bundled fonts) so the app
        // launches fully offline once installed.
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,webmanifest}'],
        // Serve the cached index.html for any navigation while offline.
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
  },
});
