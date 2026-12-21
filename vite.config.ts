import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // « prompt » : une nouvelle version attend que l'élève la demande (bandeau), au lieu de recharger la page sous ses doigts.
      registerType: 'prompt',
      // Le précache ne contient que l'application (code, polices, icônes). Les livres vivent dans IndexedDB, jamais dans le cache du service worker.
      includeAssets: ['plai-logo.jpg', 'icon-192.png', 'icon-512.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff,woff2,png,jpg}'], globIgnores: ['captures/**'], navigateFallback: '/index.html', navigateFallbackDenylist: [/^\/mode-emploi.*\.html$/] },
      manifest: {
        name: 'LivrActif',
        short_name: 'LivrActif',
        description: 'Lire et écouter un livre, phrase par phrase, avec ses propres réglages de lecture.',
        lang: 'fr',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        theme_color: '#0f6e56',
        background_color: '#faf9f7',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test-setup.ts'],
    css: false,
    // L'atelier a sa propre configuration de test (Node + jsdom).
    exclude: [...configDefaults.exclude, 'atelier/**'],
  },
})
