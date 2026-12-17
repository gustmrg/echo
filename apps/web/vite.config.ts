import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:8080',
        changeOrigin: true,
      },
      // Sign-in keeps the browser's Host, so Google redirects back through this origin.
      '/auth': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:8080' },
      '/signin-google': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:8080' },
    },
  },
})
