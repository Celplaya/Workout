import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Journey',
        short_name: 'Journey',
        description: 'Doelen, leren, woorden en training in één app',
        lang: 'nl',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0e0f11',
        theme_color: '#0e0f11',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        // De hele Koran (±3,5 MB) niet vooraf binnenhalen; een soera wordt bewaard zodra je hem opent.
        globIgnores: ['quran/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/quran/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'quran', expiration: { maxEntries: 130 } },
          },
        ],
        // Ruimte voor de ingebedde apps (journey, Wortschatz) en de lesdata.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Wortschatz laadt zijn bestanden met ?v=<commit> (tegen de iOS-cache).
        ignoreURLParametersMatching: [/^v$/],
        navigateFallback: '/index.html',
        // PocketBase API and admin dashboard must never be served from the cache.
        navigateFallbackDenylist: [/^\/api\//, /^\/_\//, /^\/journey\//, /^\/words\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    // During development the PocketBase API runs on :8090.
    proxy: { '/api': 'http://127.0.0.1:8090' },
  },
  preview: {
    proxy: { '/api': 'http://127.0.0.1:8090' },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
