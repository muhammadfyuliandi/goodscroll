import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon-v2.svg',
        'goodscroll-icon-v2.svg',
        'apple-touch-icon.png',
        'apple-touch-icon-v2.png',
        'icon-192-v2.png',
        'icon-512-v2.png',
        'icon-maskable-512-v2.png',
        'screenshots/flow-mobile.png',
        'screenshots/ritual-mobile.png',
      ],
      manifest: {
        id: '/',
        lang: 'en',
        dir: 'ltr',
        name: 'Goodscroll — Calm Book Reader',
        short_name: 'Goodscroll',
        description:
          'Replace doomscrolling with your own books in a calm, 10-card vertical reading ritual.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        prefer_related_applications: false,
        categories: ['books', 'education', 'lifestyle'],
        launch_handler: {
          client_mode: ['focus-existing', 'auto'],
        },
        shortcuts: [
          {
            name: 'Continue Reading',
            short_name: 'Read',
            description: 'Jump right back into your active book',
            url: '/',
            icons: [{ src: 'icon-192-v2.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Reading Ritual',
            short_name: 'Ritual',
            description: 'Check your 90-day streak and daily card goal',
            url: '/ritual',
            icons: [{ src: 'icon-192-v2.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
        file_handlers: [
          {
            action: '/',
            accept: {
              'application/epub+zip': ['.epub'],
              'text/plain': ['.txt'],
              'text/markdown': ['.md'],
            },
          },
        ],
        screenshots: [
          {
            src: 'screenshots/flow-mobile.png',
            sizes: '390x844',
            type: 'image/png',
            form_factor: 'narrow',
            label: 'Goodscroll Flow — Editorial vertical reading with chapter progress and highlights',
          },
          {
            src: 'screenshots/ritual-mobile.png',
            sizes: '390x844',
            type: 'image/png',
            form_factor: 'narrow',
            label: 'Goodscroll Reading Ritual — 90-day OLED heatmap and weekly Doomscroll Reclaimed summary',
          },
        ],
        icons: [
          {
            src: 'icon-192-v2.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512-v2.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-maskable-512-v2.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'goodscroll-icon-v2.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
});
