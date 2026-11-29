import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// journey draait als tab binnen de gecombineerde app en wordt geserveerd
// onder /journey/ (zie web/scripts/embed.sh). Zelfde PocketBase-origin als
// de rest, dus de login wordt gedeeld.
export default defineConfig({
  base: '/journey/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: '../../web/public/journey',
    emptyOutDir: true,
  },
  server: {
    proxy: { '/api': 'http://127.0.0.1:8090' },
  },
})
