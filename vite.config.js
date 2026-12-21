import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // Registered explicitly via virtual:pwa-register/react to protect active exams
      includeAssets: [
        'manifest.webmanifest',
        'icons/icon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/maskable-512.png',
        'icons/apple-touch-icon-180.png',
        'data/syllabus.json',
        'data/questions/manifest.json',
      ],
      manifest: false,
      workbox: {
        // Cache ONLY app shell, styles, scripts, icons, and fonts.
        // The question bank lives in IndexedDB and is intentionally NOT precached by the SW.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,ttf}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/data\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /\/data\/(?:syllabus\.json|questions\/manifest\.json)$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'neetbooster-meta',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.js'],
  },
});
