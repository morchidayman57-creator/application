import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string };

/**
 * KaTeX fournit ses polices en trois formats. Tous les iPhone visés lisent le plus léger :
 * on retire les deux autres, qui triplent la taille de l'appli.
 */
function lightKatexFonts(): Plugin {
  return {
    name: 'polices-katex-legeres',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('katex.min.css')) return null;
      const light = code.replace(/,url\([^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, '');
      return { code: light, map: null };
    },
  };
}

/** L'appli ne peut charger ou contacter que ses propres fichiers. */
const SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  // KaTeX place ses symboles avec des styles écrits dans les balises.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function securityPolicy(): Plugin {
  return {
    name: 'regles-de-securite',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  // Chemins relatifs : l'appli fonctionne à la racine d'un site comme dans un sous-dossier.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    target: ['es2022', 'safari16'],
    // Les licences de React, KaTeX et des autres outils inclus dans l'appli.
    license: { fileName: 'licences.md' },
  },
  plugins: [
    lightKatexFonts(),
    react(),
    securityPolicy(),
    VitePWA({
      // La mise à jour attend que l'on touche « Mettre à jour », jamais au milieu d'une séance.
      registerType: 'prompt',
      injectRegister: false,
      // Les icônes sont déjà dans la liste des fichiers à garder, plus bas.
      includeManifestIcons: false,
      manifest: {
        name: 'Mes révisions',
        short_name: 'Mes révisions',
        description: 'Fiches, QCM et répétition espacée, même sans connexion.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f5f7fd',
        theme_color: '#f5f7fd',
        categories: ['education'],
        icons: [
          { src: 'icones/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icones/icone-masquable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Tout est enregistré sur l'iPhone à la première ouverture, polices comprises.
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
