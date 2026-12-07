/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Where the app lives on the web.
// - While we use the GitHub address (scepter-mom-app.github.io/App/), the deploy
//   workflow sets BASE_PATH=/App/.
// - Once app.scepter.mom is connected, the workflow sets BASE_PATH=/ instead.
// Local development always uses "/".
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // We register it in src/lib/pwa.ts so new versions reload the page automatically.
      injectRegister: false,
      includeAssets: ['icons/favicon-32.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Scepter',
        short_name: 'Scepter',
        description: 'Come boldly. A personal prayer, a private journal and calm at night.',
        lang: 'en',
        theme_color: '#F5F4F2',
        background_color: '#F5F4F2',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Morning reminders: show the notification and open Scepter on tap (public/push-sw.js).
        importScripts: ['push-sw.js'],
        // Deep links open the app even when offline.
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // Startup images are read by iOS itself, not by the app: no need to precache 84 of them.
        globIgnores: ['**/splash/**'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    css: false,
  },
});
