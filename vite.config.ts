import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
    // Vercel sets this while it builds.
    __ON_VERCEL__: JSON.stringify(process.env.VERCEL === '1'),
  },
  build: {
    rolldownOptions: {
      // Libraries get their own file, so an app update doesn't make phones download them again.
      output: { codeSplitting: { groups: [{ name: 'libs', test: /node_modules.*\.m?js$/ }] } },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Osarai Japanese Review',
        short_name: 'Osarai',
        description: 'Local-first Japanese spaced repetition for kana, kanji, and vocabulary.',
        theme_color: '#f6f1e7',
        background_color: '#f6f1e7',
        display: 'standalone',
        start_url: '/',
        lang: 'en',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,ico,woff2}'],
        // Each iPhone needs only one launch picture, and saves it when the app is installed.
        globIgnores: ['splash/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/\.txt$/],
      },
    }),
  ],
})
