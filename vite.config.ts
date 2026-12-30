import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
// `--mode native` builds the web part of the iOS and Android apps: relative paths, no service worker.
export default defineConfig(({ mode }) => ({
  base: mode === 'native' ? './' : '/strength-tracker/',
  build: { outDir: mode === 'native' ? 'dist-native' : 'dist' },
  plugins: [
    VitePWA({
      disable: mode === 'native',
      registerType: 'prompt',
      injectRegister: null,
      filename: 'sw.js',
      scope: '/strength-tracker/',
      includeAssets: [
        'photos/*',
        'icon-*.png',
        'apple-touch-icon*.png',
        'favicon*.png',
        'streak-achievements/*.PNG',
      ],
      manifest: {
        name: 'Strength Trainer 2.0',
        short_name: 'Strength',
        description: 'Your training. Your progress.',
        theme_color: '#101114',
        background_color: '#101114',
        display: 'standalone',
        id: '/strength-tracker/',
        start_url: '/strength-tracker/',
        scope: '/strength-tracker/',
        icons: [
          { src: 'icon-st-v2-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-st-v2-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icon-st-v2-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,mjs,css,html,png,jpg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 6_000_000,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
}));
