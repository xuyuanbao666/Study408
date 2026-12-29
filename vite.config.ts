import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { emptyOutDir: true, target: 'es2022', assetsInlineLimit: 3072, chunkSizeWarningLimit: 650 },
  server: { host: '127.0.0.1' },
})
