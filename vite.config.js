/**
 * @type {import('vite').UserConfig}
 * Vite configuration for MetaForge AI
 */

import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  server: {
    port: 3000,
  },
})
