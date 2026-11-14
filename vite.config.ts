import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    port: 5174
  },
  build: {
    // Los íconos y el logo van siempre como archivos de imagen (Vite mete los chicos dentro del
    // código como data:image/svg+xml)
    assetsInlineLimit: 0
  }
})
